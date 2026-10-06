"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { encryptToken, decryptToken } from "@/lib/security/encryption";
import {
  fetchGitHubUser,
  fetchPublicRepositories,
  fetchRepoLanguages,
  refreshAccessToken,
  revokeOAuthGrant,
} from "@/lib/services/github";
import {
  verifyVercelUrl,
} from "@/lib/services/vercel";
import {
  verifyBehanceUrl,
} from "@/lib/services/behance";
import {
  fetchDribbbleUser,
  fetchDribbbleShots,
} from "@/lib/services/dribbble";
import { autoLinkEvidenceForUser } from "@/lib/actions/skills";
import { Database, EvidenceWithSkills } from "@/types/database";

export type SanitizedConnectedAccount = Omit<
  Database["public"]["Tables"]["connected_accounts"]["Row"],
  "access_token" | "refresh_token"
>;

export type ProviderEvidenceItem = Database["public"]["Tables"]["provider_evidence"]["Row"];

export type ActionResult<T = unknown> = {
  error: string | null;
  success?: boolean;
  data?: T;
  message?: string;
};

/**
 * Retrieves all connected accounts for the authenticated user with sensitive tokens stripped.
 */
export async function getConnectedAccounts(): Promise<ActionResult<SanitizedConnectedAccount[]>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", data: [] };
  }

  const { data, error } = await supabase
    .from("connected_accounts")
    .select(
      "id, user_id, provider, provider_account_id, provider_username, profile_url, avatar_url, token_expires_at, refresh_token_expires_at, scopes, is_active, connection_status, last_synced_at, last_sync_error, metadata, created_at, updated_at"
    )
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message, data: [] };
  }

  return { error: null, success: true, data: (data as SanitizedConnectedAccount[]) || [] };
}

/**
 * Synchronizes public repositories and languages for a connected GitHub account.
 * Enforces ownership, concurrency lock, and idempotent database upserts.
 */
export async function syncGitHubAccount(connectedAccountId: string): Promise<ActionResult<{ count: number }>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  // 1. Ownership & Account Verification
  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("*")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account || account.user_id !== user.id) {
    return { error: "Connected account not found or access denied." };
  }

  // 2. Concurrency Lock Check (prevent double execution)
  const metadata = (account.metadata as Record<string, unknown>) || {};
  const isSyncing = metadata.sync_in_progress === true || metadata.sync_in_progress === "true";
  const startedAt = typeof metadata.sync_started_at === "string" ? new Date(metadata.sync_started_at).getTime() : 0;
  const now = Date.now();

  // If sync started less than 2 minutes ago, treat as active lock
  if (isSyncing && now - startedAt < 120000) {
    return { error: null, success: true, message: "Sync is already in progress.", data: { count: 0 } };
  }

  // 3. Acquire Lock & Create Sync Record
  const updatedMetadata = { ...metadata, sync_in_progress: true, sync_started_at: new Date().toISOString() };
  await supabase
    .from("connected_accounts")
    .update({ metadata: updatedMetadata })
    .eq("id", account.id)
    .eq("user_id", user.id);

  const { data: syncRecord } = await supabase
    .from("sync_records")
    .insert({
      user_id: user.id,
      connected_account_id: account.id,
      provider: account.provider,
      status: "started",
      items_synced: 0,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  const syncRecordId = syncRecord?.id;

  try {
    // 4. Token Resolution & Expiry Check
    let accessToken: string;
    try {
      accessToken = decryptToken(account.access_token);
    } catch {
      throw new Error("FAILED_DECRYPT_TOKEN");
    }

    // Handle token refresh if expiring tokens are enabled
    if (account.token_expires_at) {
      const expiresAt = new Date(account.token_expires_at).getTime();
      const fiveMinutesBefore = expiresAt - 5 * 60 * 1000;

      if (now >= fiveMinutesBefore && account.refresh_token) {
        try {
          const decryptedRefresh = decryptToken(account.refresh_token);
          const newTokens = await refreshAccessToken(decryptedRefresh);
          accessToken = newTokens.access_token;

          const encryptedNewAccess = encryptToken(newTokens.access_token);
          const encryptedNewRefresh = newTokens.refresh_token ? encryptToken(newTokens.refresh_token) : account.refresh_token;
          const newExpiresAt = newTokens.expires_in ? new Date(now + newTokens.expires_in * 1000).toISOString() : null;

          await supabase
            .from("connected_accounts")
            .update({
              access_token: encryptedNewAccess,
              refresh_token: encryptedNewRefresh,
              token_expires_at: newExpiresAt,
              updated_at: new Date().toISOString(),
            })
            .eq("id", account.id)
            .eq("user_id", user.id);
        } catch (refreshErr) {
          console.warn("[Sync GitHub] Token refresh failed:", refreshErr);
          await supabase
            .from("connected_accounts")
            .update({
              connection_status: "error",
              last_sync_error: "OAuth authorization expired. Please reconnect your account.",
              metadata: { ...updatedMetadata, sync_in_progress: false },
            })
            .eq("id", account.id)
            .eq("user_id", user.id);

          return { error: "GitHub authorization has expired. Please reconnect your account." };
        }
      }
    }

    // 5. Fetch Public Repositories (Bounded: up to 100 repos)
    const repos = await fetchPublicRepositories(accessToken, account.provider_username);

    // 6. Fetch Languages for top 15 updated non-fork repositories (Optimization)
    const languageBreakdowns: Record<string, Record<string, number>> = {};
    const topReposToAnalyze = repos.filter((r) => !r.fork).slice(0, 15);

    await Promise.all(
      topReposToAnalyze.map(async (repo) => {
        const langs = await fetchRepoLanguages(accessToken, account.provider_username, repo.name);
        languageBreakdowns[repo.id] = langs;
      })
    );

    // 7. Idempotent Upsert of Evidence Items
    const fetchedExternalIds: string[] = [];

    for (const repo of repos) {
      fetchedExternalIds.push(repo.id);

      const languagesJson = languageBreakdowns[repo.id] || (repo.language ? { [repo.language]: 1 } : {});

      const { error: upsertError } = await supabase
        .from("provider_evidence")
        .upsert(
          {
            user_id: user.id,
            connected_account_id: account.id,
            provider: "github",
            evidence_type: "repository",
            external_id: repo.id,
            title: repo.name,
            url: repo.html_url,
            description: repo.description,
            primary_language: repo.language,
            languages: languagesJson,
            stars_count: repo.stargazers_count,
            forks_count: repo.forks_count,
            topics: repo.topics,
            is_fork: repo.fork,
            is_archived: repo.archived,
            visibility: "public",
            pushed_at: repo.pushed_at,
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: "connected_account_id,evidence_type,external_id",
          }
        );

      if (upsertError) {
        console.warn(`[Sync GitHub] Error upserting repo ${repo.name}:`, upsertError.message);
      }
    }

    // 8. Delete any repositories no longer present in public feed (e.g. deleted or made private)
    if (fetchedExternalIds.length > 0) {
      const { data: existingEvidence } = await supabase
        .from("provider_evidence")
        .select("id, external_id")
        .eq("connected_account_id", account.id)
        .eq("user_id", user.id);

      if (existingEvidence && existingEvidence.length > 0) {
        const externalIdSet = new Set(fetchedExternalIds);
        const toDeleteIds = (existingEvidence as { id: string; external_id: string }[])
          .filter((item) => !externalIdSet.has(item.external_id))
          .map((item) => item.id);

        if (toDeleteIds.length > 0) {
          await supabase.from("provider_evidence").delete().in("id", toDeleteIds).eq("user_id", user.id);
        }
      }
    }

    // 9. Update Account & Sync Records
    const completedAt = new Date().toISOString();
    await supabase
      .from("connected_accounts")
      .update({
        connection_status: "connected",
        last_synced_at: completedAt,
        last_sync_error: null,
        metadata: { ...updatedMetadata, sync_in_progress: false },
        updated_at: completedAt,
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    if (syncRecordId) {
      await supabase
        .from("sync_records")
        .update({
          status: "completed",
          items_synced: repos.length,
          completed_at: completedAt,
        })
        .eq("id", syncRecordId)
        .eq("user_id", user.id);
    }

  // 10. Automatically scan and link newly discovered evidence to matching user skills
  try {
    await autoLinkEvidenceForUser(user.id);
  } catch (linkErr) {
    console.warn("[Sync GitHub] Auto-linking warning:", linkErr);
  }

  // Revalidate relevant pages
  revalidatePath("/dashboard/connected-accounts");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard/skills");
  revalidatePath("/dashboard");

  return { error: null, success: true, data: { count: repos.length } };
} catch (err: unknown) {
    const rawMessage = err instanceof Error ? err.message : "Unknown error during synchronization.";
    let userMessage = "Failed to synchronize GitHub repositories. Please try again.";

    if (rawMessage === "UNAUTHORIZED_TOKEN") {
      userMessage = "GitHub authorization has expired or was revoked. Please reconnect.";
      await supabase
        .from("connected_accounts")
        .update({ connection_status: "error", last_sync_error: userMessage })
        .eq("id", account.id)
        .eq("user_id", user.id);
    } else if (rawMessage === "RATE_LIMIT_EXCEEDED") {
      userMessage = "GitHub API rate limit reached. Please wait a few minutes before trying again.";
    }

    // Release sync lock
    await supabase
      .from("connected_accounts")
      .update({
        last_sync_error: userMessage,
        metadata: { ...updatedMetadata, sync_in_progress: false },
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    if (syncRecordId) {
      await supabase
        .from("sync_records")
        .update({
          status: "failed",
          error_message: userMessage,
          completed_at: new Date().toISOString(),
        })
        .eq("id", syncRecordId)
        .eq("user_id", user.id);
    }

    return { error: userMessage };
  }
}

/**
 * Retrieves all synced provider evidence items for the authenticated user,
 * enriched with their linked skills.
 */
export async function getConnectedAccountEvidence(
  provider?: string
): Promise<ActionResult<EvidenceWithSkills[]>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", data: [] };
  }

  let query = supabase
    .from("provider_evidence")
    .select("*")
    .eq("user_id", user.id)
    .order("stars_count", { ascending: false });

  if (provider) {
    query = query.eq("provider", provider);
  }

  const { data: evidenceItems, error } = await query;

  if (error) {
    return { error: error.message, data: [] };
  }

  if (!evidenceItems || evidenceItems.length === 0) {
    return { error: null, success: true, data: [] };
  }

  // Fetch skill_evidence links for these evidence items
  const evidenceIds = evidenceItems.map((e: { id: string }) => e.id);
  const { data: links } = await supabase
    .from("skill_evidence")
    .select(`
      id,
      skill_id,
      evidence_id,
      link_type,
      confidence,
      skill:skills(id, name, category)
    `)
    .in("evidence_id", evidenceIds)
    .eq("user_id", user.id);

  const linksByEvidenceId: Record<string, Array<{
    id: string;
    skillId: string;
    skillName: string;
    category: string;
    linkType: "auto" | "manual";
    confidence: string;
  }>> = {};

  if (links) {
    for (const l of links) {
      if (!linksByEvidenceId[l.evidence_id]) {
        linksByEvidenceId[l.evidence_id] = [];
      }
      const skillInfo = l.skill as unknown as { id: string; name: string; category: string } | null;
      if (skillInfo) {
        linksByEvidenceId[l.evidence_id].push({
          id: l.id,
          skillId: l.skill_id,
          skillName: skillInfo.name,
          category: skillInfo.category,
          linkType: l.link_type as "auto" | "manual",
          confidence: l.confidence,
        });
      }
    }
  }

  const enriched: EvidenceWithSkills[] = (evidenceItems as EvidenceWithSkills[]).map((item: EvidenceWithSkills) => ({
    ...item,
    linkedSkills: linksByEvidenceId[item.id] || [],
  }));

  return { error: null, success: true, data: enriched };
}

/**
 * Disconnects a GitHub account: attempts remote OAuth revocation, deletes all
 * associated public evidence, and removes stored credentials from SkillProof.
 */
export async function disconnectGitHubAccount(connectedAccountId: string): Promise<ActionResult> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  // 1. Verify Ownership
  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("id, access_token, user_id")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account || account.user_id !== user.id) {
    return { error: "Connected account not found or access denied." };
  }

  // 2. Best-effort Remote Grant Revocation
  try {
    const accessToken = decryptToken(account.access_token);
    await revokeOAuthGrant(accessToken);
  } catch (err) {
    console.warn(
      `[Disconnect GitHub] Remote revocation failed for account ${account.id}:`,
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  // 3. Delete Associated Evidence Items
  await supabase
    .from("provider_evidence")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 4. Delete Sync Records
  await supabase
    .from("sync_records")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 5. Delete Connected Account Record (purges all encrypted tokens)
  const { error: deleteError } = await supabase
    .from("connected_accounts")
    .delete()
    .eq("id", account.id)
    .eq("user_id", user.id);

  if (deleteError) {
    return { error: deleteError.message };
  }

  // Revalidate paths
  revalidatePath("/dashboard/connected-accounts");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { error: null, success: true };
}


/**
 * Connects and verifies a public Vercel project deployment URL for the authenticated user.
 */
export async function connectVercelUrlAction(inputUrl: string): Promise<ActionResult<{ url: string; title: string }>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!inputUrl) {
    return { error: "Please enter a Vercel project URL." };
  }

  try {
    // 1. Validate & Verify Public Reachability with SSRF Protection
    const verificationResult = await verifyVercelUrl(inputUrl);
    const { normalizedUrl, hostname, projectTitle, verifiedAt } = verificationResult;

    const providerAccountId = `vercel:${hostname}`;
    const dummyEncryptedToken = encryptToken(`public_url:${hostname}`);

    // 2. Atomic Upsert of connected_accounts record
    const { data: accountRecord, error: dbError } = await supabase
      .from("connected_accounts")
      .upsert(
        {
          user_id: user.id,
          provider: "vercel",
          provider_account_id: providerAccountId,
          provider_username: hostname,
          profile_url: normalizedUrl,
          avatar_url: `https://avatar.vercel.sh/${encodeURIComponent(hostname)}`,
          access_token: dummyEncryptedToken,
          refresh_token: null,
          token_expires_at: null,
          refresh_token_expires_at: null,
          scopes: [],
          is_active: true,
          connection_status: "connected",
          last_synced_at: verifiedAt,
          last_sync_error: null,
          metadata: {
            source: "url_verification",
            deployment_url: normalizedUrl,
            verified_at: verifiedAt,
            verification_status: "reachable",
          },
          updated_at: verifiedAt,
        },
        { onConflict: "user_id,provider" }
      )
      .select("id")
      .single();

    if (dbError || !accountRecord) {
      return { error: dbError?.message || "Failed to save Vercel connection." };
    }

    // 3. Upsert evidence item into provider_evidence
    const evidenceJson = {
      source: "url_verification",
      deployment_url: normalizedUrl,
      verified_at: verifiedAt,
      verification_status: "reachable",
    };

    const { error: evidenceError } = await supabase
      .from("provider_evidence")
      .upsert(
        {
          user_id: user.id,
          connected_account_id: accountRecord.id,
          provider: "vercel",
          evidence_type: "project",
          external_id: `vercel-url:${hostname}`,
          title: projectTitle || hostname,
          url: normalizedUrl,
          description: "Public Vercel deployment verified by SkillProof",
          primary_language: "JavaScript/TypeScript",
          languages: evidenceJson,
          stars_count: 0,
          forks_count: 0,
          topics: ["vercel", "deployment", "live"],
          is_fork: false,
          is_archived: false,
          visibility: "public",
          pushed_at: verifiedAt,
          updated_at: verifiedAt,
        },
        {
          onConflict: "connected_account_id,evidence_type,external_id",
        }
      );

    if (evidenceError) {
      console.warn("[Vercel Connect] Evidence upsert warning:", evidenceError.message);
    }

    try {
      await autoLinkEvidenceForUser(user.id);
    } catch (linkErr) {
      console.warn("[Vercel Connect] Auto-linking warning:", linkErr);
    }

    revalidatePath("/dashboard/connected-accounts");
    revalidatePath("/dashboard/evidence");
    revalidatePath("/dashboard/skills");
    revalidatePath("/dashboard");

    return {
      error: null,
      success: true,
      data: { url: normalizedUrl, title: projectTitle },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { error: message };
  }
}

/**
 * Re-verifies the live deployment reachability for a connected Vercel account.
 */
export async function syncVercelAccount(connectedAccountId: string): Promise<ActionResult<{ count: number }>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("*")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account) {
    return { error: "Vercel connection not found." };
  }

  const metadata = (account.metadata as Record<string, any>) || {};
  const targetUrl = metadata.deployment_url || account.profile_url;

  if (!targetUrl) {
    return { error: "No Vercel deployment URL associated with this connection." };
  }

  try {
    const verified = await verifyVercelUrl(targetUrl);
    const now = new Date().toISOString();

    await supabase
      .from("connected_accounts")
      .update({
        connection_status: "connected",
        last_synced_at: now,
        last_sync_error: null,
        metadata: {
          ...metadata,
          verified_at: now,
          verification_status: "reachable",
        },
        updated_at: now,
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    // Update corresponding evidence record
    await supabase
      .from("provider_evidence")
      .update({
        updated_at: now,
        languages: {
          source: "url_verification",
          deployment_url: verified.normalizedUrl,
          verified_at: now,
          verification_status: "reachable",
        },
      })
      .eq("connected_account_id", account.id)
      .eq("user_id", user.id);

    try {
      await autoLinkEvidenceForUser(user.id);
    } catch (linkErr) {
      console.warn("[Sync Vercel] Auto-linking warning:", linkErr);
    }

    revalidatePath("/dashboard/connected-accounts");
    revalidatePath("/dashboard/evidence");
    revalidatePath("/dashboard/skills");
    revalidatePath("/dashboard");

    return { error: null, success: true, data: { count: 1 } };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase
      .from("connected_accounts")
      .update({
        connection_status: "error",
        last_sync_error: message,
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    return { error: message };
  }
}

/**
 * Disconnects a Vercel account: purges stored evidence and connection records from SkillProof.
 */
export async function disconnectVercelAccount(connectedAccountId: string): Promise<ActionResult> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  // 1. Verify Ownership
  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("id, user_id")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account || account.user_id !== user.id) {
    return { error: "Connected account not found or access denied." };
  }

  // 2. Delete Associated Evidence Items
  await supabase
    .from("provider_evidence")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 3. Delete Sync Records
  await supabase
    .from("sync_records")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 4. Delete Connected Account Record
  const { error: deleteError } = await supabase
    .from("connected_accounts")
    .delete()
    .eq("id", account.id)
    .eq("user_id", user.id);

  if (deleteError) {
    return { error: deleteError.message };
  }

  // Revalidate paths
  revalidatePath("/dashboard/connected-accounts");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { error: null, success: true };
}

/**
 * Connects and verifies a public Behance profile or project URL for the authenticated user.
 */
export async function connectBehanceUrlAction(
  inputUrl: string
): Promise<ActionResult<{ url: string; title: string; username?: string }>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!inputUrl) {
    return { error: "Please enter a valid Behance profile or project URL." };
  }

  try {
    // 1. Validate & Verify Public Reachability with SSRF Protection
    const verificationResult = await verifyBehanceUrl(inputUrl);
    const { normalizedUrl, hostname, username, title, description, urlType, verifiedAt } =
      verificationResult;

    const providerAccountId = `behance:${username || normalizedUrl}`;
    const dummyEncryptedToken = encryptToken(`public_url:${normalizedUrl}`);

    const displayUsername = username ? `@${username}` : (title || hostname);
    const avatarUrl = username
      ? `https://ui-avatars.com/api/?name=${encodeURIComponent(username)}&background=0057ff&color=fff`
      : null;

    // 2. Atomic Upsert of connected_accounts record
    const { data: accountRecord, error: dbError } = await supabase
      .from("connected_accounts")
      .upsert(
        {
          user_id: user.id,
          provider: "behance",
          provider_account_id: providerAccountId,
          provider_username: displayUsername,
          profile_url: normalizedUrl,
          avatar_url: avatarUrl,
          access_token: dummyEncryptedToken,
          refresh_token: null,
          token_expires_at: null,
          refresh_token_expires_at: null,
          scopes: [],
          is_active: true,
          connection_status: "connected",
          last_synced_at: verifiedAt,
          last_sync_error: null,
          metadata: {
            source: "url_verification",
            connection_type: "public_url",
            verification_method: "url",
            url: normalizedUrl,
            title: title || null,
            description: description || null,
            username: username || null,
            verified_at: verifiedAt,
            status: "verified",
          },
          updated_at: verifiedAt,
        },
        { onConflict: "user_id,provider" }
      )
      .select("id")
      .single();

    if (dbError || !accountRecord) {
      return { error: dbError?.message || "Failed to save Behance connection." };
    }

    // 3. Upsert evidence item into provider_evidence
    const evidenceJson = {
      source: "url_verification",
      connection_type: "public_url",
      verification_method: "url",
      url: normalizedUrl,
      title: title || null,
      description: description || null,
      username: username || null,
      verified_at: verifiedAt,
      status: "verified",
    };

    const { error: evidenceError } = await supabase
      .from("provider_evidence")
      .upsert(
        {
          user_id: user.id,
          connected_account_id: accountRecord.id,
          provider: "behance",
          evidence_type: urlType === "gallery" ? "project" : "portfolio",
          external_id: `behance-url:${normalizedUrl}`,
          title: title || (username ? `@${username}'s Behance Portfolio` : "Behance Showcase"),
          url: normalizedUrl,
          description: description || "Public Behance portfolio verified by SkillProof",
          primary_language: "Design/UI",
          languages: evidenceJson,
          stars_count: 0,
          forks_count: 0,
          topics: ["behance", "design", "portfolio", "ui-ux"],
          is_fork: false,
          is_archived: false,
          visibility: "public",
          pushed_at: verifiedAt,
          updated_at: verifiedAt,
        },
        {
          onConflict: "connected_account_id,evidence_type,external_id",
        }
      );

    if (evidenceError) {
      console.warn("[Behance Connect] Evidence upsert warning:", evidenceError.message);
    }

    try {
      await autoLinkEvidenceForUser(user.id);
    } catch (linkErr) {
      console.warn("[Behance Connect] Auto-linking warning:", linkErr);
    }

    revalidatePath("/dashboard/connected-accounts");
    revalidatePath("/dashboard/evidence");
    revalidatePath("/dashboard/skills");
    revalidatePath("/dashboard");

    return {
      error: null,
      success: true,
      data: { url: normalizedUrl, title: title || "Behance Showcase", username: username || undefined },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { error: message };
  }
}

/**
 * Re-verifies the live portfolio reachability for a connected Behance account.
 */
export async function syncBehanceAccount(connectedAccountId: string): Promise<ActionResult<{ count: number }>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("*")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account) {
    return { error: "Behance connection not found." };
  }

  const metadata = (account.metadata as Record<string, any>) || {};
  const targetUrl = metadata.url || account.profile_url;

  if (!targetUrl) {
    return { error: "No Behance URL associated with this connection." };
  }

  try {
    const verified = await verifyBehanceUrl(targetUrl);
    const now = new Date().toISOString();

    const displayUsername = verified.username ? `@${verified.username}` : (verified.title || verified.hostname);

    await supabase
      .from("connected_accounts")
      .update({
        provider_username: displayUsername,
        connection_status: "connected",
        last_synced_at: now,
        last_sync_error: null,
        metadata: {
          ...metadata,
          title: verified.title || metadata.title,
          description: verified.description || metadata.description,
          username: verified.username || metadata.username,
          verified_at: now,
          status: "verified",
        },
        updated_at: now,
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    // Update corresponding evidence record
    await supabase
      .from("provider_evidence")
      .update({
        updated_at: now,
        languages: {
          source: "url_verification",
          connection_type: "public_url",
          verification_method: "url",
          url: verified.normalizedUrl,
          title: verified.title || null,
          description: verified.description || null,
          username: verified.username || null,
          verified_at: now,
          status: "verified",
        },
      })
      .eq("connected_account_id", account.id)
      .eq("user_id", user.id);

    try {
      await autoLinkEvidenceForUser(user.id);
    } catch (linkErr) {
      console.warn("[Sync Behance] Auto-linking warning:", linkErr);
    }

    revalidatePath("/dashboard/connected-accounts");
    revalidatePath("/dashboard/evidence");
    revalidatePath("/dashboard/skills");
    revalidatePath("/dashboard");

    return { error: null, success: true, data: { count: 1 } };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase
      .from("connected_accounts")
      .update({
        connection_status: "error",
        last_sync_error: message,
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    return { error: message };
  }
}

/**
 * Disconnects a Behance account: purges stored evidence and connection records from SkillProof.
 */
export async function disconnectBehanceAccount(connectedAccountId: string): Promise<ActionResult> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  // 1. Verify Ownership
  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("id, user_id")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account || account.user_id !== user.id) {
    return { error: "Connected account not found or access denied." };
  }

  // 2. Delete Associated Evidence Items
  await supabase
    .from("provider_evidence")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 3. Delete Sync Records
  await supabase
    .from("sync_records")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 4. Delete Connected Account Record
  const { error: deleteError } = await supabase
    .from("connected_accounts")
    .delete()
    .eq("id", account.id)
    .eq("user_id", user.id);

  if (deleteError) {
    return { error: deleteError.message };
  }

  // Revalidate paths
  revalidatePath("/dashboard/connected-accounts");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { error: null, success: true };
}

/**
 * Synchronizes public shots and profile metadata for a connected Dribbble account.
 * Decrypts token server-side, fetches shots via Dribbble API, and upserts evidence into provider_evidence.
 */
export async function syncDribbbleAccount(connectedAccountId: string): Promise<ActionResult<{ count: number }>> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  // 1. Account Ownership & Verification
  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("*")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account) {
    return { error: "Dribbble connection not found or access denied." };
  }

  // 2. Token Decryption
  let accessToken: string;
  try {
    accessToken = decryptToken(account.access_token);
  } catch {
    await supabase
      .from("connected_accounts")
      .update({
        connection_status: "error",
        last_sync_error: "Stored token decryption failed. Please reconnect your account.",
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    return { error: "Dribbble authorization token is invalid. Please reconnect." };
  }

  try {
    // 3. Fetch User Profile & Shots
    const profile = await fetchDribbbleUser(accessToken);
    const shots = await fetchDribbbleShots(accessToken);

    const now = new Date().toISOString();
    const fetchedExternalIds: string[] = [];

    // 4. Upsert evidence into provider_evidence
    for (const shot of shots) {
      fetchedExternalIds.push(shot.id);

      const shotMetadata = {
        source: "dribbble",
        likes: shot.likes_count,
        comments: shot.comments_count,
        views: shot.views_count,
        published_at: shot.published_at,
      };

      const { error: upsertError } = await supabase
        .from("provider_evidence")
        .upsert(
          {
            user_id: user.id,
            connected_account_id: account.id,
            provider: "dribbble",
            evidence_type: "shot",
            external_id: shot.id,
            title: shot.title,
            url: shot.html_url,
            description: shot.description || "Public Dribbble design shot",
            primary_language: null,
            languages: shotMetadata,
            stars_count: 0,
            forks_count: 0,
            topics: shot.tags.length > 0 ? shot.tags : ["dribbble", "design", "ui"],
            is_fork: false,
            is_archived: false,
            visibility: "public",
            pushed_at: shot.published_at || now,
            updated_at: now,
          },
          {
            onConflict: "connected_account_id,evidence_type,external_id",
          }
        );

      if (upsertError) {
        console.warn(`[Sync Dribbble] Error upserting shot ${shot.id}:`, upsertError.message);
      }
    }

    // 5. Clean up removed shots if any
    if (fetchedExternalIds.length > 0) {
      const { data: existingEvidence } = await supabase
        .from("provider_evidence")
        .select("id, external_id")
        .eq("connected_account_id", account.id)
        .eq("user_id", user.id);

      if (existingEvidence && existingEvidence.length > 0) {
        const externalIdSet = new Set(fetchedExternalIds);
        const toDeleteIds = (existingEvidence as { id: string; external_id: string }[])
          .filter((item) => !externalIdSet.has(item.external_id))
          .map((item) => item.id);

        if (toDeleteIds.length > 0) {
          await supabase.from("provider_evidence").delete().in("id", toDeleteIds).eq("user_id", user.id);
        }
      }
    }

    // 6. Update Connected Account Record
    const displayUsername = profile.username ? `@${profile.username}` : (profile.name || account.provider_username);

    await supabase
      .from("connected_accounts")
      .update({
        provider_username: displayUsername,
        profile_url: profile.html_url,
        avatar_url: profile.avatar_url || account.avatar_url,
        connection_status: "connected",
        last_synced_at: now,
        last_sync_error: null,
        metadata: {
          ...((account.metadata as Record<string, any>) || {}),
          name: profile.name,
          username: profile.username,
          bio: profile.bio,
          location: profile.location,
          website: profile.website,
          shots_count: shots.length,
          last_synced: now,
        },
        updated_at: now,
      })
      .eq("id", account.id)
      .eq("user_id", user.id);

    try {
      await autoLinkEvidenceForUser(user.id);
    } catch (linkErr) {
      console.warn("[Sync Dribbble] Auto-linking warning:", linkErr);
    }

    revalidatePath("/dashboard/connected-accounts");
    revalidatePath("/dashboard/evidence");
    revalidatePath("/dashboard/skills");
    revalidatePath("/dashboard");

    return { error: null, success: true, data: { count: shots.length } };
  } catch (err: unknown) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    let userMessage = "Failed to synchronize Dribbble account. Please try again.";

    if (rawMessage === "UNAUTHORIZED_TOKEN") {
      userMessage = "Dribbble authorization token expired or revoked. Please reconnect.";
      await supabase
        .from("connected_accounts")
        .update({ connection_status: "error", last_sync_error: userMessage })
        .eq("id", account.id)
        .eq("user_id", user.id);
    }

    return { error: userMessage };
  }
}

/**
 * Disconnects a Dribbble account: purges stored evidence, sync records, and credentials from SkillProof.
 */
export async function disconnectDribbbleAccount(connectedAccountId: string): Promise<ActionResult> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  if (!connectedAccountId) {
    return { error: "Account ID is required." };
  }

  // 1. Verify Ownership
  const { data: account, error: accountError } = await supabase
    .from("connected_accounts")
    .select("id, user_id")
    .eq("id", connectedAccountId)
    .eq("user_id", user.id)
    .single();

  if (accountError || !account || account.user_id !== user.id) {
    return { error: "Connected account not found or access denied." };
  }

  // 2. Delete Associated Evidence Items
  await supabase
    .from("provider_evidence")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 3. Delete Sync Records
  await supabase
    .from("sync_records")
    .delete()
    .eq("connected_account_id", account.id)
    .eq("user_id", user.id);

  // 4. Delete Connected Account Record
  const { error: deleteError } = await supabase
    .from("connected_accounts")
    .delete()
    .eq("id", account.id)
    .eq("user_id", user.id);

  if (deleteError) {
    return { error: deleteError.message };
  }

  // Revalidate paths
  revalidatePath("/dashboard/connected-accounts");
  revalidatePath("/dashboard/evidence");
  revalidatePath("/dashboard");

  return { error: null, success: true };
}


