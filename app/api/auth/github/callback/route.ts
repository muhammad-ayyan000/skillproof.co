import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { exchangeOAuthCode, fetchGitHubUser } from "@/lib/services/github";
import { encryptToken } from "@/lib/security/encryption";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/github/callback
 *
 * Step-labelled debug version: every failing step logs its exact error to the
 * server console AND surfaces a safe, specific message to the redirect URL.
 * No secrets, tokens, or keys are ever logged or exposed.
 */
export async function GET(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const searchParams = request.nextUrl.searchParams;

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  // Read security cookies
  const cookieState = request.cookies.get("sp_gh_state")?.value;
  const cookieVerifier = request.cookies.get("sp_gh_verifier")?.value;
  const cookieUid = request.cookies.get("sp_gh_uid")?.value;

  // Helper: clean redirect that always clears security cookies
  const createCleanRedirect = (path: string) => {
    const res = NextResponse.redirect(`${origin}${path}`);
    res.cookies.delete("sp_gh_state");
    res.cookies.delete("sp_gh_verifier");
    res.cookies.delete("sp_gh_uid");
    return res;
  };

  // STEP 1 — Provider returned an error
  if (error) {
    const message =
      error === "access_denied"
        ? "GitHub authorization was declined."
        : errorDescription || error;
    console.log("[GitHub CB] STEP 1 FAIL — provider error:", error);
    return createCleanRedirect(
      `/dashboard/connected-accounts?error=${encodeURIComponent(message)}`
    );
  }

  // STEP 2 — Validate active Supabase session
  const supabaseSession = createServerSupabaseClient();
  const { data: authData, error: userError } = await supabaseSession.auth.getUser();

  if (userError || !authData?.user) {
    console.error("[GitHub CB] STEP 2 FAIL — auth.getUser() error:", userError?.message ?? "no user");
    return createCleanRedirect("/login?redirectTo=/dashboard/connected-accounts");
  }

  const user = authData.user;
  console.log("[GitHub CB] STEP 2 OK — user:", user.id);

  // STEP 3 — CSRF state validation
  if (!state || !cookieState || state !== cookieState) {
    console.error("[GitHub CB] STEP 3 FAIL — state mismatch", {
      hasState: !!state,
      hasCookieState: !!cookieState,
      match: state === cookieState,
    });
    return createCleanRedirect(
      `/dashboard/connected-accounts?error=${encodeURIComponent(
        "Security validation failed (state mismatch). Please try again."
      )}`
    );
  }
  console.log("[GitHub CB] STEP 3 OK — state validated");

  // STEP 3b — PKCE verifier presence
  if (!code || !cookieVerifier) {
    console.error("[GitHub CB] STEP 3b FAIL — missing code or verifier", {
      hasCode: !!code,
      hasVerifier: !!cookieVerifier,
    });
    return createCleanRedirect(
      `/dashboard/connected-accounts?error=${encodeURIComponent(
        "Missing authorization code or verifier. Please try connecting again."
      )}`
    );
  }
  console.log("[GitHub CB] STEP 3b OK — code and verifier present");

  // STEP 3c — UID consistency
  if (cookieUid && cookieUid !== user.id) {
    console.error("[GitHub CB] STEP 3c FAIL — UID mismatch");
    return createCleanRedirect(
      `/dashboard/connected-accounts?error=${encodeURIComponent(
        "Session mismatch during OAuth flow. Please try again."
      )}`
    );
  }
  console.log("[GitHub CB] STEP 3c OK — UID consistent");

  const supabase = createServerSupabaseClient();

  try {
    const redirectUri =
      process.env.GITHUB_REDIRECT_URI || `${origin}/api/auth/github/callback`;

    // STEP 4 — Exchange authorization code for access token
    let tokens: Awaited<ReturnType<typeof exchangeOAuthCode>>;
    try {
      console.log("[GitHub CB] STEP 4 — exchanging code...");
      tokens = await exchangeOAuthCode(code, cookieVerifier, redirectUri);
      console.log(
        "[GitHub CB] STEP 4 OK — token received, scope:",
        JSON.stringify(tokens.scope ?? "(none)")
      );
    } catch (exchangeErr) {
      const msg =
        exchangeErr instanceof Error ? exchangeErr.message : String(exchangeErr);
      console.error("[GitHub CB] STEP 4 FAIL — code exchange error:", msg);
      return createCleanRedirect(
        `/dashboard/connected-accounts?error=${encodeURIComponent(
          `GitHub code exchange failed: ${msg}`
        )}`
      );
    }

    // STEP 5 — Fetch GitHub user profile
    let profile: Awaited<ReturnType<typeof fetchGitHubUser>>;
    try {
      console.log("[GitHub CB] STEP 5 — fetching GitHub profile...");
      profile = await fetchGitHubUser(tokens.access_token);
      console.log(
        "[GitHub CB] STEP 5 OK — login:",
        profile.login,
        "id:",
        profile.id
      );
    } catch (profileErr) {
      const msg =
        profileErr instanceof Error ? profileErr.message : String(profileErr);
      console.error("[GitHub CB] STEP 5 FAIL — profile fetch error:", msg);
      return createCleanRedirect(
        `/dashboard/connected-accounts?error=${encodeURIComponent(
          `GitHub profile fetch failed: ${msg}`
        )}`
      );
    }

    // STEP 6 — Duplicate account check
    console.log("[GitHub CB] STEP 6 — checking for duplicate binding...");
    const { data: existingAccount, error: dupCheckError } = await supabase
      .from("connected_accounts")
      .select("id, user_id")
      .eq("provider", "github")
      .eq("provider_account_id", profile.id)
      .neq("user_id", user.id)
      .maybeSingle();

    if (dupCheckError) {
      console.error(
        "[GitHub CB] STEP 6 — duplicate check query error:",
        dupCheckError.message,
        "code:",
        dupCheckError.code
      );
    }
    if (existingAccount) {
      console.warn("[GitHub CB] STEP 6 FAIL — account already linked to another user");
      return createCleanRedirect(
        `/dashboard/connected-accounts?error=${encodeURIComponent(
          "This GitHub account is already connected to another SkillProof user."
        )}`
      );
    }
    console.log("[GitHub CB] STEP 6 OK — no duplicate found");

    // STEP 7 — Encrypt tokens at rest
    let encryptedAccessToken: string;
    let encryptedRefreshToken: string | null;
    try {
      console.log("[GitHub CB] STEP 7 — encrypting tokens...");
      encryptedAccessToken = encryptToken(tokens.access_token);
      encryptedRefreshToken = tokens.refresh_token
        ? encryptToken(tokens.refresh_token)
        : null;
      console.log("[GitHub CB] STEP 7 OK — tokens encrypted");
    } catch (encryptErr) {
      const msg =
        encryptErr instanceof Error ? encryptErr.message : String(encryptErr);
      console.error("[GitHub CB] STEP 7 FAIL — encryption error:", msg);
      return createCleanRedirect(
        `/dashboard/connected-accounts?error=${encodeURIComponent(
          `Token encryption failed: ${msg}`
        )}`
      );
    }

    const now = Date.now();
    const tokenExpiresAt = tokens.expires_in
      ? new Date(now + tokens.expires_in * 1000).toISOString()
      : null;
    const refreshTokenExpiresAt = tokens.refresh_token_expires_in
      ? new Date(now + tokens.refresh_token_expires_in * 1000).toISOString()
      : null;

    // STEP 8 — DB upsert
    console.log("[GitHub CB] STEP 8 — upserting connected_accounts...");
    const { error: dbError } = await supabase
      .from("connected_accounts")
      .upsert(
        {
          user_id: user.id,
          provider: "github",
          provider_account_id: profile.id,
          provider_username: profile.login,
          profile_url: profile.html_url,
          avatar_url: profile.avatar_url,
          access_token: encryptedAccessToken,
          refresh_token: encryptedRefreshToken,
          token_expires_at: tokenExpiresAt,
          refresh_token_expires_at: refreshTokenExpiresAt,
          scopes: [],
          is_active: true,
          connection_status: "connected",
          last_synced_at: null,
          last_sync_error: null,
          metadata: {
            public_repos_count: profile.public_repos,
            bio: profile.bio,
            name: profile.name,
          },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,provider" }
      );

    if (dbError) {
      console.error(
        "[GitHub CB] STEP 8 FAIL — DB upsert error:",
        dbError.message,
        "| code:", dbError.code,
        "| details:", dbError.details,
        "| hint:", dbError.hint
      );

      if (
        dbError.code === "23505" ||
        dbError.message.includes("uq_provider_account") ||
        dbError.message.includes("duplicate key")
      ) {
        return createCleanRedirect(
          `/dashboard/connected-accounts?error=${encodeURIComponent(
            "This GitHub account is already connected to another SkillProof user."
          )}`
        );
      }

      // Surface the real DB error (safe — no token data)
      return createCleanRedirect(
        `/dashboard/connected-accounts?error=${encodeURIComponent(
          `Database error (${dbError.code ?? "unknown"}): ${dbError.message}`
        )}`
      );
    }

    console.log("[GitHub CB] STEP 8 OK — record saved");

    // Revalidate Next.js server-side paths to purge stale page cache
    try {
      revalidatePath("/dashboard/connected-accounts");
      revalidatePath("/dashboard");
      revalidatePath("/dashboard/evidence");
    } catch {
      /* ignore revalidation warning if outside request context */
    }

    // STEP 9 — Redirect
    console.log("[GitHub CB] STEP 9 — redirecting to dashboard");
    return createCleanRedirect(
      "/dashboard/connected-accounts?status=connected&provider=github"
    );
  } catch (err: unknown) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    console.error("[GitHub CB] UNHANDLED ERROR:", rawMessage);
    if (err instanceof Error && err.stack) {
      console.error("[GitHub CB] Stack:", err.stack);
    }

    return createCleanRedirect(
      `/dashboard/connected-accounts?error=${encodeURIComponent(
        `Unexpected error: ${rawMessage}`
      )}`
    );
  }
}
