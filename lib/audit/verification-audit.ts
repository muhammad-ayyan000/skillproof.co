import { createAdminSupabaseClient } from "@/lib/supabase/server";
import {
  AssessmentEvaluation,
  SkillRow,
  SkillVerificationEvidenceDTO,
  SkillVerificationEvidenceResult,
  SkillVerificationStatus,
  SkillVerificationTimelineItem,
  VerificationAuditEventRow,
  VerificationEventType,
} from "@/types/database";

const FORBIDDEN_METADATA_KEYS = new Set([
  "apikey",
  "api_key",
  "secret",
  "webhooksecret",
  "webhook_secret",
  "inquiryid",
  "inquiry_id",
  "personainquiryid",
  "persona_inquiry_id",
  "ssn",
  "govid",
  "gov_id",
  "governmentid",
  "government_id",
  "biometrics",
  "selfie",
  "selfieurl",
  "selfie_url",
  "documentid",
  "document_id",
  "password",
  "token",
  "accesstoken",
  "access_token",
  "refreshtoken",
  "refresh_token",
  "sessiontoken",
  "session_token",
  "answers",
  "submittedanswers",
  "submitted_answers",
  "gradingmanifest",
  "grading_manifest",
  "gradingkey",
  "grading_key",
]);

/**
 * Strips all sensitive, secret, biometric, or private grading keys from audit metadata.
 */
export function sanitizeAuditMetadata(metadata?: Record<string, unknown> | null): Record<string, unknown> {
  if (!metadata || typeof metadata !== "object") {
    return {};
  }

  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    const normalizedKey = key.toLowerCase().replace(/[-_]/g, "");
    if (FORBIDDEN_METADATA_KEYS.has(normalizedKey) || FORBIDDEN_METADATA_KEYS.has(key.toLowerCase())) {
      continue;
    }
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

/**
 * Appends an immutable verification audit event to public.verification_audit_events.
 * Operates server-side via admin client to prevent client-side forgery or tampering.
 */
export async function recordVerificationAuditEvent(params: {
  userId: string;
  eventType: VerificationEventType;
  skillId?: string | null;
  assessmentAttemptId?: string | null;
  certificateId?: string | null;
  metadataSafe?: Record<string, unknown> | null;
  eventAt?: string;
  client?: any;
}): Promise<{ success: boolean; eventId?: string; error?: string }> {
  if (!params.userId?.trim() || !params.eventType?.trim()) {
    return { success: false, error: "Invalid audit event parameters." };
  }

  try {
    const supabase = params.client || createAdminSupabaseClient();
    const cleanMetadata = sanitizeAuditMetadata(params.metadataSafe);
    const eventTime = params.eventAt || new Date().toISOString();

    const { data, error } = await supabase
      .from("verification_audit_events")
      .insert({
        user_id: params.userId.trim(),
        skill_id: params.skillId || null,
        assessment_attempt_id: params.assessmentAttemptId || null,
        certificate_id: params.certificateId || null,
        event_type: params.eventType.trim(),
        event_at: eventTime,
        metadata_safe: cleanMetadata,
      })
      .select("id")
      .single();

    if (error) {
      console.warn("[recordVerificationAuditEvent] Warning inserting audit event:", error.message);
      return { success: false, error: error.message };
    }

    return { success: true, eventId: data?.id };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to record audit event.";
    console.warn("[recordVerificationAuditEvent] Non-fatal exception:", msg);
    return { success: false, error: msg };
  }
}

/**
 * Human-readable label generator for verification audit timeline items.
 */
function getTimelineLabel(eventType: string): { label: string; defaultDesc: string } {
  switch (eventType) {
    case "identity_verified":
      return { label: "Identity Verified", defaultDesc: "User completed identity verification via provider." };
    case "assessment_started":
      return { label: "Assessment Started", defaultDesc: "Adaptive competency benchmark attempt initiated." };
    case "assessment_completed":
      return { label: "Assessment Completed", defaultDesc: "MCQ benchmark answers submitted for evaluation." };
    case "assessment_passed":
      return { label: "Assessment Passed", defaultDesc: "MCQ benchmark passed required score thresholds." };
    case "assessment_failed":
      return { label: "Assessment Failed", defaultDesc: "MCQ benchmark score fell below passing threshold." };
    case "project_proof_submitted":
      return { label: "Project Proof Submitted", defaultDesc: "Practical project evidence submitted for review." };
    case "project_evaluated":
      return { label: "Project Evaluated", defaultDesc: "AI competency evaluation performed on project proof." };
    case "skill_verified":
      return { label: "Skill Verified", defaultDesc: "Skill achieved verified status based on evidence chain." };
    case "certificate_issued":
      return { label: "Certificate Issued", defaultDesc: "Official SkillProof certificate generated." };
    default:
      return { label: eventType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), defaultDesc: "Verification lifecycle event." };
  }
}

/**
 * Core server-side evidence resolver.
 * Resolves the structured internal trust chain for a user's skill:
 * IDENTITY VERIFIED -> ASSESSMENT ATTEMPT -> MCQ RESULT -> PROJECT PROOF ->
 * AI EVALUATION -> FINAL SCORE -> SKILL VERIFIED -> CERTIFICATE ISSUED
 *
 * Performs strict integrity checks and returns a safe, sanitized DTO.
 */
export async function resolveSkillVerificationEvidence(
  userId: string,
  skillId: string,
  customSupabase?: any
): Promise<SkillVerificationEvidenceResult> {
  if (!userId?.trim()) {
    return { success: false, error: "Unauthorized access: invalid user.", data: null };
  }
  if (!skillId?.trim()) {
    return { success: false, error: "Invalid skill ID.", data: null };
  }

  try {
    const supabase = customSupabase || createAdminSupabaseClient();
    const cleanUserId = userId.trim();
    const cleanSkillId = skillId.trim();

    // 1. Fetch Skill Record and Validate Ownership
    const { data: skill, error: skillError } = await supabase
      .from("skills")
      .select("id, user_id, name, category, status, score, created_at, updated_at")
      .eq("id", cleanSkillId)
      .eq("user_id", cleanUserId)
      .maybeSingle();

    if (skillError || !skill) {
      return { success: false, error: "Skill not found or access denied.", data: null };
    }

    // 2. Fetch Identity Verification Record
    const { data: idRecord } = await supabase
      .from("identity_verifications")
      .select("provider, status, verified_at, updated_at, created_at")
      .eq("user_id", cleanUserId)
      .maybeSingle();

    const identityStatus = (idRecord?.status as any) || "unverified";
    const isIdentityVerified = identityStatus === "verified";
    const identityVerifiedAt =
      idRecord?.verified_at ||
      (isIdentityVerified ? idRecord?.updated_at || idRecord?.created_at || null : null);

    // 3. Fetch Most Relevant Assessment Attempt (prefer passed attempt, then latest)
    const { data: attempts } = await supabase
      .from("assessment_attempts")
      .select(`
        id,
        user_id,
        skill_id,
        status,
        score,
        evaluation,
        started_at,
        submitted_at,
        created_at,
        updated_at
      `)
      .eq("skill_id", cleanSkillId)
      .eq("user_id", cleanUserId)
      .order("created_at", { ascending: false })
      .limit(5);

    type AttemptItem = NonNullable<typeof attempts>[number];
    let selectedAttempt: AttemptItem | null = null;
    if (attempts && attempts.length > 0) {
      selectedAttempt = attempts.find((a: AttemptItem) => a.status === "passed") || attempts[0];
    }

    const evalData = (selectedAttempt?.evaluation as AssessmentEvaluation) || null;
    const projectProof = evalData?.project_proof || null;
    const projectVerification = evalData?.project_verification || null;

    // 4. Fetch Associated Certificate if issued
    const { data: cert } = await supabase
      .from("certificates")
      .select("id, certificate_number, issue_date, is_valid, user_id, skill_id")
      .eq("skill_id", cleanSkillId)
      .eq("user_id", cleanUserId)
      .maybeSingle();

    // 5. Fetch Audit Trail Events
    const { data: auditRows } = await supabase
      .from("verification_audit_events")
      .select("id, event_type, event_at, metadata_safe")
      .eq("user_id", cleanUserId)
      .eq("skill_id", cleanSkillId)
      .order("event_at", { ascending: true });

    // 6. Execute Strict Integrity Review Checks
    const integrityWarnings: string[] = [];
    let isIntegrityValid = true;

    // Check 1: Skill is verified but Identity is not verified
    if (skill.status === "verified" && !isIdentityVerified) {
      isIntegrityValid = false;
      integrityWarnings.push("Skill status is 'verified' but user identity is not verified.");
    }

    // Check 2: Skill is verified but no passing assessment attempt exists
    if (skill.status === "verified" && (!selectedAttempt || selectedAttempt.status !== "passed")) {
      isIntegrityValid = false;
      integrityWarnings.push("Skill status is 'verified' but no passed assessment attempt exists.");
    }

    // Check 3: Skill is verified but project proof or AI evaluation is missing
    if (skill.status === "verified") {
      if (!projectProof || !projectProof.project_title) {
        isIntegrityValid = false;
        integrityWarnings.push("Skill status is 'verified' but project proof submission is missing.");
      }
      const evalDecision = evalData?.verification_decision;
      const isEvalVerified = evalDecision === "verified" || projectVerification?.verified === true;
      if (!isEvalVerified) {
        isIntegrityValid = false;
        integrityWarnings.push("Skill status is 'verified' but AI evaluation decision does not indicate verified.");
      }
    }

    // Check 4: Certificate exists but skill is not verified
    if (cert && skill.status !== "verified") {
      isIntegrityValid = false;
      integrityWarnings.push("Certificate exists for this skill, but skill status is not 'verified'.");
    }

    // Check 5: Certificate exists without a matching passed assessment attempt
    if (cert && (!selectedAttempt || selectedAttempt.status !== "passed")) {
      isIntegrityValid = false;
      integrityWarnings.push("Certificate exists but no matching passed assessment attempt was found.");
    }

    // Check 6: Check audit trail mismatch if audit events claim skill_verified but DB skill != verified
    if (auditRows && auditRows.some((e: any) => e.event_type === "skill_verified") && skill.status !== "verified") {
      isIntegrityValid = false;
      integrityWarnings.push("Audit events record 'skill_verified' event, but current skill status is not 'verified'.");
    }

    const integrityStatus: "valid" | "INTEGRITY_REVIEW_REQUIRED" = isIntegrityValid
      ? "valid"
      : "INTEGRITY_REVIEW_REQUIRED";

    // 7. Assemble Chronological Timeline
    const timeline: SkillVerificationTimelineItem[] = [];

    if (auditRows && auditRows.length > 0) {
      for (const event of auditRows) {
        const { label, defaultDesc } = getTimelineLabel(event.event_type);
        const meta = event.metadata_safe as Record<string, unknown> | null;
        let desc = defaultDesc;

        if (event.event_type === "assessment_completed" && meta?.score !== undefined) {
          desc = `MCQ Benchmark completed with score ${meta.score}%.`;
        } else if (event.event_type === "project_evaluated" && meta?.final_score !== undefined) {
          desc = `Project proof evaluated. Final weighted verification score: ${meta.final_score}%.`;
        } else if (event.event_type === "certificate_issued" && meta?.certificate_number) {
          desc = `Certificate ${meta.certificate_number} issued.`;
        }

        timeline.push({
          eventType: event.event_type,
          label,
          timestamp: event.event_at,
          description: desc,
        });
      }
    } else {
      // Fall back to trusted database timestamps when audit table is populated via backfill/live records
      if (isIdentityVerified && identityVerifiedAt) {
        timeline.push({
          eventType: "identity_verified",
          label: "Identity Verified",
          timestamp: identityVerifiedAt,
          description: `Identity verified via ${idRecord?.provider || "Persona"} provider.`,
        });
      }
      if (selectedAttempt?.started_at) {
        timeline.push({
          eventType: "assessment_started",
          label: "Assessment Started",
          timestamp: selectedAttempt.started_at,
          description: "Assessment attempt initiated.",
        });
      }
      if (selectedAttempt?.submitted_at) {
        timeline.push({
          eventType: selectedAttempt.status === "passed" ? "assessment_passed" : "assessment_completed",
          label: selectedAttempt.status === "passed" ? "Assessment Passed" : "Assessment Completed",
          timestamp: selectedAttempt.submitted_at,
          description: `MCQ score: ${evalData?.score ?? selectedAttempt.score ?? 0}%.`,
        });
      }
      if (projectProof?.submitted_at) {
        timeline.push({
          eventType: "project_proof_submitted",
          label: "Project Proof Submitted",
          timestamp: projectProof.submitted_at,
          description: `Project proof: ${projectProof.project_title || "Technical project"}.`,
        });
        timeline.push({
          eventType: "project_evaluated",
          label: "Project Evaluated",
          timestamp: projectProof.submitted_at,
          description: `Final verification score: ${evalData?.final_verification_score ?? skill.score ?? 0}%.`,
        });
      }
      if (skill.status === "verified") {
        timeline.push({
          eventType: "skill_verified",
          label: "Skill Verified",
          timestamp: skill.updated_at || new Date().toISOString(),
          description: `Skill '${skill.name}' verified and recorded in matrix.`,
        });
      }
      if (cert) {
        timeline.push({
          eventType: "certificate_issued",
          label: "Certificate Issued",
          timestamp: cert.issue_date,
          description: `Official certificate ${cert.certificate_number} issued.`,
        });
      }
    }

    // Sort timeline chronologically
    timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    // 8. Build Safe Normalized Evidence DTO
    const mcqScore = typeof evalData?.score === "number" ? evalData.score : selectedAttempt?.score || null;
    const finalScore =
      typeof evalData?.final_verification_score === "number"
        ? evalData.final_verification_score
        : skill.score ?? null;

    const evidenceDTO: SkillVerificationEvidenceDTO = {
      skillId: skill.id,
      skillName: skill.name,
      category: skill.category,
      skillStatus: skill.status as SkillVerificationStatus,
      verifiedAt: skill.status === "verified" ? skill.updated_at : null,
      finalScore,
      integrityStatus,
      integrityWarnings,
      identity: {
        status: identityStatus,
        verified: isIdentityVerified,
        verifiedAt: identityVerifiedAt,
        provider: idRecord?.provider || "persona",
      },
      assessment: selectedAttempt
        ? {
          attemptId: selectedAttempt.id,
          status: selectedAttempt.status,
          startedAt: selectedAttempt.started_at,
          completedAt: selectedAttempt.submitted_at || null,
          mcqScore,
          criticalPassed: evalData?.critical_passed ?? null,
        }
        : null,
      projectProof: projectProof
        ? {
          submitted: Boolean(projectProof.project_title),
          submittedAt: projectProof.submitted_at || selectedAttempt?.submitted_at || null,
          projectTitle: projectProof.project_title || null,
          projectUrl: projectProof.project_url || null,
          evidenceType: projectProof.evidence_type || null,
        }
        : null,
      evaluation: evalData
        ? {
          status: evalData.verification_decision || "none",
          score: typeof projectVerification?.overall_project_score === "number"
            ? projectVerification.overall_project_score
            : null,
          evaluatedAt: projectProof?.submitted_at || selectedAttempt?.submitted_at || null,
          confidence: typeof projectVerification?.confidence === "number" ? projectVerification.confidence : null,
          skillRelevanceScore: typeof projectVerification?.skill_relevance_score === "number"
            ? projectVerification.skill_relevance_score
            : null,
        }
        : null,
      certificate: cert
        ? {
          issued: true,
          id: cert.id,
          certificateNumber: cert.certificate_number,
          issuedAt: cert.issue_date,
          isValid: cert.is_valid,
        }
        : null,
      timeline,
    };

    return {
      success: true,
      error: null,
      data: evidenceDTO,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to resolve skill verification evidence.";
    console.error("[resolveSkillVerificationEvidence] Unexpected exception:", err);
    return {
      success: false,
      error: msg,
      data: null,
    };
  }
}
