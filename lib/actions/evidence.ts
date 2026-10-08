"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveSkillVerificationEvidence } from "@/lib/audit/verification-audit";
import { SkillVerificationEvidenceResult } from "@/types/database";

/**
 * Server action to retrieve the full, verified evidence chain for a specific skill.
 * 
 * Strict Security Boundaries:
 * 1. Requires authenticated session (auth.uid()).
 * 2. Never accepts or trusts client-supplied user IDs.
 * 3. Enforces skill ownership (user can only inspect their own evidence chain).
 * 4. Returns a sanitized, safe SkillVerificationEvidenceDTO.
 * 5. NEVER exposes Persona API keys, webhook secrets, session tokens,
 *    raw identity documents, biometrics, or private assessment grading manifests.
 */
export async function getSkillVerificationEvidence(
  skillId: string
): Promise<SkillVerificationEvidenceResult> {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      success: false,
      error: "Not authenticated.",
      data: null,
    };
  }

  if (!skillId?.trim()) {
    return {
      success: false,
      error: "Invalid skill ID parameter.",
      data: null,
    };
  }

  return await resolveSkillVerificationEvidence(user.id, skillId.trim());
}
