"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { PublicProofProfile, PublicVerifiedSkill, AssessmentEvaluation } from "@/types/database";

export interface ProofProfileResult {
  error: string | null;
  success: boolean;
  data?: PublicProofProfile | null;
}

/**
 * Retrieves a sanitized, public-safe DTO for a user's Public Proof Profile.
 * Strictly filters out email, user_id, assessment attempt IDs, answer keys,
 * grading manifests, raw AI prompts, red_flags, and private database fields.
 */
export async function getPublicProofProfile(username: string): Promise<ProofProfileResult> {
  const supabase = createServerSupabaseClient();
  const cleanUsername = username.trim().toLowerCase();

  if (!cleanUsername) {
    return { error: "Invalid username.", success: false, data: null };
  }

  // 1. Get current viewer (if logged in)
  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();

  // 2. Fetch Profile record matching username
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("user_id, username, full_name, headline, bio, is_public")
    .ilike("username", cleanUsername)
    .maybeSingle();

  if (profileError || !profile) {
    return { error: `Profile '${username}' not found.`, success: false, data: null };
  }

  const isOwner = Boolean(currentUser && currentUser.id === profile.user_id);
  const isPublic = Boolean(profile.is_public);

  // If profile is private and viewer is not the owner, hide verified skills
  if (!isPublic && !isOwner) {
    return {
      error: "This SkillProof profile is currently private.",
      success: true,
      data: {
        username: profile.username || username,
        fullName: profile.full_name || profile.username || username,
        headline: "",
        bio: "",
        isPublic: false,
        isOwner: false,
        verifiedSkills: [],
      },
    };
  }

  // 3. Fetch ONLY skills with status = 'verified' for this user
  const { data: verifiedSkillsData, error: skillsError } = await supabase
    .from("skills")
    .select("id, name, category, score, updated_at")
    .eq("user_id", profile.user_id)
    .eq("status", "verified")
    .order("updated_at", { ascending: false });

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

  const { data: attemptsData } = await supabase
    .from("assessment_attempts")
    .select("skill_id, evaluation, submitted_at, updated_at")
    .in("skill_id", skillIds)
    .eq("user_id", profile.user_id)
    .eq("status", "passed")
    .order("updated_at", { ascending: false });

  const { data: certsData } = await supabase
    .from("certificates")
    .select("skill_id, certificate_number")
    .in("skill_id", skillIds)
    .eq("user_id", profile.user_id);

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

      return {
        name: skill.name,
        category: skill.category,
        finalScore,
        mcqScore,
        projectScore,
        projectTitle: proof?.project_title || `${skill.name} Technical Implementation`,
        projectDescription: proof?.project_description || "Demonstrated practical engineering competency via verified code evidence.",
        projectUrl: proof?.project_url || "",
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
