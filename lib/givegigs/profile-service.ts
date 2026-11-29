import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { _getAdminClient } from "./auth";
import { sanitizeEvidenceUrl, sanitizeEvidenceText } from "./url-sanitizer";
import { GiveGigsWorkerProfileDTO, GiveGigsVerifiedSkillDTO } from "./types";
import { AssessmentEvaluation } from "@/types/database";

export interface GetGiveGigsProfileResult {
  success: boolean;
  notFound?: boolean;
  worker?: GiveGigsWorkerProfileDTO;
  error?: string;
}

/**
 * Retrieves a worker's public, GiveGigs-consented profile and verified skills.
 *
 * Privacy & Consent Enforcement:
 * 1. Checks that the requested username exists.
 * 2. Requires BOTH `profiles.is_public = true` AND `profiles.givegigs_opt_in = true`.
 * 3. If either check fails, returns `{ success: false, notFound: true }` (consistent 404),
 *    preventing enumeration of private accounts or worker consent choices.
 * 4. Strictly queries skills with `status = 'verified'`. Unverified, draft, or failed skills are omitted.
 * 5. Sanitizes all project evidence URLs against the safe domain allowlist.
 * 6. Never exposes email, user_id, database UUIDs, evaluation prompts, answer keys, or AI internals.
 */
export async function getGiveGigsWorkerProfile(
  rawUsername: string,
  injectedAdminClient?: any
): Promise<GetGiveGigsProfileResult> {
  if (!rawUsername || typeof rawUsername !== "string") {
    return { success: false, notFound: true, error: "Invalid username." };
  }

  const cleanUsername = rawUsername.trim().toLowerCase();

  // Validate format constraints: [a-zA-Z0-9_]{3,30}
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
    return { success: false, notFound: true, error: "Invalid username format." };
  }

  // Escape underscore for PostgreSQL ILIKE literal matching
  const ilikePattern = cleanUsername.replace(/_/g, "\\_");

  try {
    const adminClient = _getAdminClient(injectedAdminClient);

    // 1. Fetch Profile record requiring is_public and givegigs_opt_in
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("user_id, username, full_name, headline, bio, is_public, givegigs_opt_in")
      .ilike("username", ilikePattern)
      .maybeSingle();

    if (profileError) {
      console.error("[GiveGigs ProfileService] Database query error:", profileError.message);
      return { success: false, error: "Database query failure." };
    }

    // Worker profile must exist
    if (!profile) {
      return { success: false, notFound: true };
    }

    // Strict Double Gate: must be public AND opted into GiveGigs
    if (!profile.is_public || !profile.givegigs_opt_in) {
      return { success: false, notFound: true };
    }

    // 2. Fetch ONLY verified skills for this worker
    const { data: verifiedSkillsData, error: skillsError } = await adminClient
      .from("skills")
      .select("id, name, category, score, updated_at")
      .eq("user_id", profile.user_id)
      .eq("status", "verified")
      .order("updated_at", { ascending: false });

    if (skillsError) {
      console.error("[GiveGigs ProfileService] Skills query error:", skillsError.message);
      return { success: false, error: "Database query failure." };
    }

    if (!verifiedSkillsData || verifiedSkillsData.length === 0) {
      return {
        success: true,
        worker: {
          username: profile.username || cleanUsername,
          fullName: profile.full_name || profile.username || cleanUsername,
          headline: profile.headline || "",
          bio: profile.bio || "",
          verifiedSkills: [],
        },
      };
    }

    // 3. Cross-reference passed attempts and valid certificates
    const skillIds = verifiedSkillsData.map((s: { id: string }) => s.id);

    const { data: attemptsData } = await adminClient
      .from("assessment_attempts")
      .select("skill_id, evaluation, submitted_at, updated_at")
      .in("skill_id", skillIds)
      .eq("user_id", profile.user_id)
      .eq("status", "passed")
      .order("updated_at", { ascending: false });

    const { data: certsData } = await adminClient
      .from("certificates")
      .select("skill_id, certificate_number")
      .in("skill_id", skillIds)
      .eq("user_id", profile.user_id)
      .eq("is_valid", true);

    const attemptsBySkill: Record<string, any> = {};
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

    // 4. Map sanitized verified skills
    const verifiedSkills: GiveGigsVerifiedSkillDTO[] = verifiedSkillsData.map(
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

        // Evidence URL sanitization against allowlist
        const sanitizedUrl = sanitizeEvidenceUrl(proof?.project_url);

        return {
          name: skill.name,
          category: skill.category,
          verificationStatus: "verified",
          finalScore,
          mcqScore,
          projectScore,
          projectTitle: sanitizeEvidenceText(
            proof?.project_title || `${skill.name} Technical Implementation`
          ),
          projectDescription: sanitizeEvidenceText(
            proof?.project_description ||
            "Demonstrated practical engineering competency via verified code evidence."
          ),
          projectUrl: sanitizedUrl,
          evidenceType: proof?.evidence_type || "github_repo",
          verifiedAt: proof?.submitted_at || attempt?.submitted_at || skill.updated_at,
          certificateNumber: certsBySkill[skill.id] || null,
        };
      }
    );

    return {
      success: true,
      worker: {
        username: profile.username || cleanUsername,
        fullName: profile.full_name || profile.username || cleanUsername,
        headline: profile.headline || "",
        bio: profile.bio || "",
        verifiedSkills,
      },
    };
  } catch (err: any) {
    console.error("[GiveGigs ProfileService] Unexpected exception:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}
