import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { _getAdminClient } from "./auth";
import { sanitizeEvidenceUrl, sanitizeEvidenceText } from "./url-sanitizer";
import { GiveGigsCertificateDTO } from "./types";

export interface GetGiveGigsCertificateResult {
  success: boolean;
  notFound?: boolean;
  certificate?: GiveGigsCertificateDTO;
  error?: string;
}

/**
 * Retrieves a verified certificate for a GiveGigs partner request.
 *
 * Privacy & Consent Enforcement:
 * 1. Validates the certificate exists and has `is_valid = true`.
 * 2. Checks the certificate owner's profile: requires BOTH `is_public = true` AND `givegigs_opt_in = true`.
 * 3. If the certificate does not exist, is revoked, belongs to a private profile, or belongs to a worker
 *    who has not opted in, returns `{ success: false, notFound: true }` (uniform non-disclosing 404).
 * 4. Sanitizes project evidence URLs against the safe domain allowlist.
 * 5. Returns only the minimum necessary DTO fields (excludes user_id, attempt_id, database UUIDs, prompts, answers).
 */
export async function getGiveGigsCertificate(
  rawCertificateNumber: string,
  injectedAdminClient?: any
): Promise<GetGiveGigsCertificateResult> {
  if (!rawCertificateNumber || typeof rawCertificateNumber !== "string") {
    return { success: false, notFound: true, error: "Invalid certificate number." };
  }

  const normalized = rawCertificateNumber.trim().toUpperCase();

  if (normalized.length < 5 || normalized.length > 32) {
    return { success: false, notFound: true, error: "Invalid certificate number format." };
  }

  try {
    const adminClient = _getAdminClient(injectedAdminClient);

    // 1. Fetch certificate by certificate_number
    const { data: cert, error: certError } = await adminClient
      .from("certificates")
      .select(`
        certificate_number,
        user_id,
        skill_name,
        category,
        final_score,
        mcq_score,
        project_score,
        project_title,
        project_description,
        project_url,
        evidence_type,
        issue_date,
        is_valid
      `)
      .eq("certificate_number", normalized)
      .maybeSingle();

    if (certError) {
      console.error("[GiveGigs CertificateService] Database query error:", certError.message);
      return { success: false, error: "Database query failure." };
    }

    if (!cert) {
      return { success: false, notFound: true };
    }

    // Must be currently valid (revoked certificates return 404 to partner)
    if (!cert.is_valid) {
      return { success: false, notFound: true };
    }

    // 2. Enforce Worker Consent: profile must be public AND givegigs_opt_in must be true
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("full_name, username, is_public, givegigs_opt_in")
      .eq("user_id", cert.user_id)
      .maybeSingle();

    if (profileError) {
      console.error("[GiveGigs CertificateService] Profile query error:", profileError.message);
      return { success: false, error: "Database query failure." };
    }

    if (!profile) {
      return { success: false, notFound: true };
    }

    // Strict Double Gate: worker must be public AND opted into GiveGigs sharing
    if (!profile.is_public || !profile.givegigs_opt_in) {
      return { success: false, notFound: true };
    }

    // Determine recipient display name safely
    const recipientName =
      profile.full_name?.trim() || profile.username?.trim() || "Verified Engineer";

    // 3. Build sanitized GiveGigsCertificateDTO
    const sanitizedProjectUrl = sanitizeEvidenceUrl(cert.project_url);

    const certificateDTO: GiveGigsCertificateDTO = {
      certificateNumber: cert.certificate_number,
      recipientName,
      skillName: cert.skill_name,
      category: cert.category,
      finalScore: Number(cert.final_score),
      mcqScore: Number(cert.mcq_score),
      projectScore: Number(cert.project_score),
      projectTitle: cert.project_title ? sanitizeEvidenceText(cert.project_title) : null,
      projectDescription: cert.project_description ? sanitizeEvidenceText(cert.project_description) : null,
      projectUrl: sanitizedProjectUrl,
      evidenceType: cert.evidence_type || null,
      issueDate: cert.issue_date,
      status: "valid",
    };

    return {
      success: true,
      certificate: certificateDTO,
    };
  } catch (err: any) {
    console.error("[GiveGigs CertificateService] Unexpected exception:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}
