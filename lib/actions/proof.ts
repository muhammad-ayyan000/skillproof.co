"use server";

import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { PublicProofProfile, PublicVerifiedSkill, AssessmentEvaluation } from "@/types/database";
import { sanitizeEvidenceUrl, sanitizeEvidenceText } from "@/lib/givegigs/url-sanitizer";

export interface ProofProfileResult {
  error: string | null;
  success: boolean;
  data?: PublicProofProfile | null;
}

/**
 * Retrieves a sanitized, public-safe DTO for a user's Public Proof Profile.
 *
 * Architecture:
 * - Uses sessionClient (createServerSupabaseClient) solely to determine current viewer identity.
 * - Uses adminClient (createAdminSupabaseClient) strictly server-side to retrieve public profile,
 *   verified skills, passed assessment proof, and issued certificates, bypassing table-level RLS
 *   without weakening live database security or exposing sensitive columns over PostgREST.
 * - Strictly filters out email, user_id, assessment attempt IDs, answer keys,
 *   grading manifests, raw AI prompts, red_flags, and private database fields.
 */
export async function getPublicProofProfile(username: string): Promise<ProofProfileResult> {
  // SEC-02: Guard against non-string inputs that may arrive via HTTP RPC or server action calls
  if (typeof username !== "string") {
    return { error: "Invalid username.", success: false, data: null };
  }

  const cleanUsername = username.trim().toLowerCase();

  if (!cleanUsername) {
    return { error: "Invalid username.", success: false, data: null };
  }

  // SEC-01: Reject inputs that do not match valid stored username format.
  // Stored usernames contain only [a-zA-Z0-9_] (3–30 chars) from both the
  // handle_new_user() trigger and the user-editable profile update flow.
  // This rejects SQL ILIKE wildcards (%) and prevents excessively long inputs
  // from reaching the database.
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
    return { error: "Invalid username.", success: false, data: null };
  }

  // SEC-01 (underscore): Escape `_` as `\_` in the ILIKE pattern so it is
  // treated as a literal character by PostgreSQL, not as a single-character wildcard.
  // PostgREST uses backslash as the SQL ILIKE escape character (the standard default).
  // The cleanUsername itself is preserved unescaped for all subsequent queries
  // (eq(), user_id lookups, etc.); only the ILIKE pattern receives escaping.
  // `%` is already rejected by the format regex above and is never escaped here.
  const ilikePattern = cleanUsername.replace(/_/g, "\\_");

  // 1. Get current viewer identity (if logged in) via user session client
  const sessionClient = createServerSupabaseClient();
  const {
    data: { user: currentUser },
  } = await sessionClient.auth.getUser();

  // 2. Fetch records via Admin Client (strictly server-side, bypassing table-level RLS)
  const adminClient = createAdminSupabaseClient();

  // Fetch Profile record matching username (case-insensitive; underscore is literal via escaping)
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("user_id, username, full_name, headline, bio, is_public")
    .ilike("username", ilikePattern)
    .maybeSingle();

  if (profileError) {
    console.error("[getPublicProofProfile] Database lookup error:", profileError.message);
    return { error: `Profile '${username}' not found.`, success: false, data: null };
  }

  if (!profile) {
    return { error: `Profile '${username}' not found.`, success: false, data: null };
  }

  const isOwner = Boolean(currentUser && currentUser.id === profile.user_id);
  const isPublic = Boolean(profile.is_public);

  // FIX 3: If profile is private and viewer is not the owner, hide verified skills, bio,
  // and NEVER disclose the user's real full name (use pseudonymous @username handle).
  if (!isPublic && !isOwner) {
    const pseudonymousHandle = `@${profile.username || username}`;
    return {
      error: "This SkillProof profile is currently private.",
      success: true,
      data: {
        username: profile.username || username,
        fullName: pseudonymousHandle,
        headline: "",
        bio: "",
        isPublic: false,
        isOwner: false,
        verifiedSkills: [],
      },
    };
  }

  // 3. Fetch ONLY skills with status = 'verified' for this user
  const { data: verifiedSkillsData, error: skillsError } = await adminClient
    .from("skills")
    .select("id, name, category, score, updated_at")
    .eq("user_id", profile.user_id)
    .eq("status", "verified")
    .order("updated_at", { ascending: false });

  if (skillsError) {
    console.error("[getPublicProofProfile] Skills lookup error:", skillsError.message);
  }

  if (skillsError || !verifiedSkillsData || verifiedSkillsData.length === 0) {
    return {
      error: null,
      success: true,
      data: {
        username: profile.username || username,
        fullName: profile.full_name || profile.username || username,
        headline: profile.headline || "",
        bio: profile.bio || "",
        isPublic,
        isOwner,
        verifiedSkills: [],
      },
    };
  }

  // 4. Cross-reference attempts and certificates to build whitelisted PublicVerifiedSkill items
  const skillIds = verifiedSkillsData.map((s: { id: string }) => s.id);

  const { data: attemptsData } = await adminClient
    .from("assessment_attempts")
    .select("skill_id, evaluation, submitted_at, updated_at")
    .in("skill_id", skillIds)
    .eq("user_id", profile.user_id)
    .eq("status", "passed")
    .order("updated_at", { ascending: false });

  // FIX 2: Filter certificates by is_valid = true to strictly exclude revoked certificates
  const { data: certsData } = await adminClient
    .from("certificates")
    .select("skill_id, certificate_number")
    .in("skill_id", skillIds)
    .eq("user_id", profile.user_id)
    .eq("is_valid", true);

  type AttemptRow = NonNullable<typeof attemptsData>[number];
  const attemptsBySkill: Record<string, AttemptRow> = {};
  if (attemptsData) {
    for (const att of attemptsData) {
      if (!attemptsBySkill[att.skill_id]) {
        attemptsBySkill[att.skill_id] = att;
      }
    }
  }

  const certsBySkill: Record<string, string> = {};
  if (certsData) {
    for (const cert of certsData) {
      if (cert.skill_id && cert.certificate_number) {
        certsBySkill[cert.skill_id] = cert.certificate_number;
      }
    }
  }

  const verifiedSkills: PublicVerifiedSkill[] = verifiedSkillsData.map(
    (skill: { id: string; name: string; category: string; score: number | null; updated_at: string }) => {
      const attempt = attemptsBySkill[skill.id];
      const evaluation = (attempt?.evaluation as AssessmentEvaluation) || {};
      const proof = evaluation.project_proof;
      const projectVerification = evaluation.project_verification;

      const mcqScore = typeof evaluation.score === "number" ? evaluation.score : 0;
      const projectScore =
        typeof projectVerification?.overall_project_score === "number"
          ? projectVerification.overall_project_score
          : 0;

      const finalScore =
        typeof evaluation.final_verification_score === "number"
          ? evaluation.final_verification_score
          : skill.score ?? Math.round(mcqScore * 0.6 + projectScore * 0.4);

      // FIX 1: Sanitize stored project URL; omit dangerous schemes, localhost & private IPs
      const rawProjectUrl = proof?.project_url || "";
      const sanitizedProjectUrl = sanitizeEvidenceUrl(rawProjectUrl);

      return {
        name: skill.name,
        category: skill.category,
        finalScore,
        mcqScore,
        projectScore,
        projectTitle: sanitizeEvidenceText(
          proof?.project_title || `${skill.name} Technical Implementation`
        ),
        projectDescription: sanitizeEvidenceText(
          proof?.project_description || "Demonstrated practical engineering competency via verified code evidence."
        ),
        projectUrl: sanitizedProjectUrl || "",
        evidenceType: proof?.evidence_type || "github_repo",
        verifiedAt: proof?.submitted_at || attempt?.submitted_at || skill.updated_at,
        certificateNumber: certsBySkill[skill.id] || null,
      };
    }
  );

  return {
    error: null,
    success: true,
    data: {
      username: profile.username || username,
      fullName: profile.full_name || profile.username || username,
      headline: profile.headline || "",
      bio: profile.bio || "",
      isPublic,
      isOwner,
      verifiedSkills,
    },
  };
}

/**
 * Toggles the authenticated user's Public Proof Profile visibility.
 */
export async function toggleProfileVisibility(isPublic: boolean): Promise<{ success: boolean; error: string | null }> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { success: false, error: "Not authenticated." };
  }

  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update({
      is_public: isPublic,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .select("username")
    .single();

  if (updateError) {
    return { success: false, error: `Failed to update profile visibility: ${updateError.message}` };
  }

  if (updated?.username) {
    revalidatePath(`/proof/${updated.username}`);
  }
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/profile");

  return { success: true, error: null };
}
