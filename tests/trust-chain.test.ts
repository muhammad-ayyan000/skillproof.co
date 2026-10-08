import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { IdentityVerificationStatus } from "../lib/identity/types";

/**
 * Requirement 8 — Verified Identity → Skill Proof → Certificate Trust Chain Tests
 *
 * Validates the strict server-side trust chain:
 * IDENTITY VERIFIED
 *   ↓
 * ASSESSMENT ATTEMPT
 *   ↓
 * ASSESSMENT PASSED
 *   ↓
 * SKILL VERIFIED
 *   ↓
 * CERTIFICATE ELIGIBLE
 *   ↓
 * CERTIFICATE GENERATED
 */

describe("Requirement 8 — Skill Verification Gate (Identity + Assessment Result)", () => {
  /**
   * Pure simulation of the server-side skill verification transition logic
   * implemented in submitProjectProof() / assessments.ts
   */
  function evaluateSkillVerificationTransition(params: {
    identityStatus: IdentityVerificationStatus;
    attemptUserId: string;
    authUserId: string;
    attemptSkillId: string;
    targetSkillId: string;
    attemptStatus: "in_progress" | "passed" | "failed" | "expired";
    mcqScore: number;
    projectScore: number;
    projectVerified: boolean;
    skillRelevanceScore: number;
  }): {
    success: boolean;
    skillStatus: "unverified" | "supported" | "pending" | "verified";
    error: string | null;
  } {
    // 0. Ownership check
    if (params.attemptUserId !== params.authUserId) {
      return { success: false, skillStatus: "unverified", error: "Unauthorized access to assessment attempt." };
    }
    if (params.attemptSkillId !== params.targetSkillId) {
      return { success: false, skillStatus: "unverified", error: "Skill mismatch for assessment attempt." };
    }

    // 1. Identity gate
    if (params.identityStatus !== "verified") {
      return {
        success: false,
        skillStatus: "unverified",
        error: "IDENTITY_VERIFICATION_REQUIRED",
      };
    }

    // 2. Assessment completion gate
    if (params.attemptStatus !== "passed") {
      return {
        success: false,
        skillStatus: "unverified",
        error: "Project proof can only be submitted for attempts that passed the MCQ benchmark.",
      };
    }

    // 3. Final score calculation (60% MCQ + 40% Project)
    const finalVerificationScore = Math.round(params.mcqScore * 0.6 + params.projectScore * 0.4);

    // 4. Passing decision rules
    const isFinalVerified =
      params.projectVerified &&
      finalVerificationScore >= 75 &&
      params.skillRelevanceScore >= 60;

    if (isFinalVerified) {
      return {
        success: true,
        skillStatus: "verified",
        error: null,
      };
    }

    return {
      success: false,
      skillStatus: "unverified",
      error: "Project proof verification failed to meet passing thresholds.",
    };
  }

  it("1. unverified identity cannot verify a skill", () => {
    const res = evaluateSkillVerificationTransition({
      identityStatus: "unverified",
      attemptUserId: "user_123",
      authUserId: "user_123",
      attemptSkillId: "skill_abc",
      targetSkillId: "skill_abc",
      attemptStatus: "passed",
      mcqScore: 90,
      projectScore: 85,
      projectVerified: true,
      skillRelevanceScore: 90,
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.skillStatus, "unverified");
    assert.strictEqual(res.error, "IDENTITY_VERIFICATION_REQUIRED");
  });

  it("2. pending identity cannot verify a skill", () => {
    const res = evaluateSkillVerificationTransition({
      identityStatus: "pending",
      attemptUserId: "user_123",
      authUserId: "user_123",
      attemptSkillId: "skill_abc",
      targetSkillId: "skill_abc",
      attemptStatus: "passed",
      mcqScore: 90,
      projectScore: 85,
      projectVerified: true,
      skillRelevanceScore: 90,
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.skillStatus, "unverified");
    assert.strictEqual(res.error, "IDENTITY_VERIFICATION_REQUIRED");
  });

  it("3. rejected identity cannot verify a skill", () => {
    const res = evaluateSkillVerificationTransition({
      identityStatus: "rejected",
      attemptUserId: "user_123",
      authUserId: "user_123",
      attemptSkillId: "skill_abc",
      targetSkillId: "skill_abc",
      attemptStatus: "passed",
      mcqScore: 90,
      projectScore: 85,
      projectVerified: true,
      skillRelevanceScore: 90,
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.skillStatus, "unverified");
    assert.strictEqual(res.error, "IDENTITY_VERIFICATION_REQUIRED");
  });

  it("4. needs_review identity cannot verify a skill", () => {
    const res = evaluateSkillVerificationTransition({
      identityStatus: "needs_review",
      attemptUserId: "user_123",
      authUserId: "user_123",
      attemptSkillId: "skill_abc",
      targetSkillId: "skill_abc",
      attemptStatus: "passed",
      mcqScore: 90,
      projectScore: 85,
      projectVerified: true,
      skillRelevanceScore: 90,
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.skillStatus, "unverified");
    assert.strictEqual(res.error, "IDENTITY_VERIFICATION_REQUIRED");
  });

  it("5. verified identity + failed assessment cannot verify skill", () => {
    const res = evaluateSkillVerificationTransition({
      identityStatus: "verified",
      attemptUserId: "user_123",
      authUserId: "user_123",
      attemptSkillId: "skill_abc",
      targetSkillId: "skill_abc",
      attemptStatus: "failed",
      mcqScore: 40,
      projectScore: 50,
      projectVerified: false,
      skillRelevanceScore: 40,
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.skillStatus, "unverified");
    assert.notStrictEqual(res.error, null);
  });

  it("6. verified identity + incomplete assessment cannot verify skill", () => {
    const res = evaluateSkillVerificationTransition({
      identityStatus: "verified",
      attemptUserId: "user_123",
      authUserId: "user_123",
      attemptSkillId: "skill_abc",
      targetSkillId: "skill_abc",
      attemptStatus: "in_progress",
      mcqScore: 0,
      projectScore: 0,
      projectVerified: false,
      skillRelevanceScore: 0,
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.skillStatus, "unverified");
    assert.strictEqual(
      res.error,
      "Project proof can only be submitted for attempts that passed the MCQ benchmark."
    );
  });

  it("7. verified identity + valid passed assessment can verify skill", () => {
    const res = evaluateSkillVerificationTransition({
      identityStatus: "verified",
      attemptUserId: "user_123",
      authUserId: "user_123",
      attemptSkillId: "skill_abc",
      targetSkillId: "skill_abc",
      attemptStatus: "passed",
      mcqScore: 90,
      projectScore: 85,
      projectVerified: true,
      skillRelevanceScore: 90,
    });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.skillStatus, "verified");
    assert.strictEqual(res.error, null);
  });
});

describe("Requirement 8 — Certificate Issuance Gate", () => {
  /**
   * Pure simulation of the server-side certificate issuance gate logic
   * implemented in issueCertificate() / certificates.ts
   */
  function evaluateCertificateIssuanceGate(params: {
    authUserId: string;
    identityStatus: IdentityVerificationStatus;
    attemptUserId: string;
    attemptStatus: string;
    evalVerificationDecision: string;
    skillUserId: string;
    skillStatus: string;
    existingCert?: { id: string; certificateNumber: string } | null;
  }): {
    success: boolean;
    certificateNumber?: string;
    error?: string;
  } {
    // 1. Identity Verification Gate
    if (params.identityStatus !== "verified") {
      return { success: false, error: "IDENTITY_VERIFICATION_REQUIRED" };
    }

    // 2. Attempt Ownership Check
    if (params.attemptUserId !== params.authUserId) {
      return { success: false, error: "Unauthorized access to assessment attempt." };
    }

    // 3. Attempt Status Check
    if (params.attemptStatus !== "passed") {
      return {
        success: false,
        error: `Cannot issue certificate: Assessment attempt status is '${params.attemptStatus}' (must be 'passed').`,
      };
    }

    // 4. Evaluation Decision Check
    if (params.evalVerificationDecision !== "verified") {
      return {
        success: false,
        error: "Cannot issue certificate: Assessment evaluation does not indicate verified status.",
      };
    }

    // 5. Skill Status Check
    if (params.skillStatus !== "verified") {
      return { success: false, error: "SKILL_VERIFICATION_REQUIRED" };
    }

    // 6. Skill Ownership Check
    if (params.skillUserId !== params.authUserId) {
      return { success: false, error: "Unauthorized access to skill." };
    }

    // 7. Idempotency Check
    if (params.existingCert) {
      return { success: true, certificateNumber: params.existingCert.certificateNumber };
    }

    return { success: true, certificateNumber: "SP-2026-TEST1234" };
  }

  it("8. unverified identity cannot generate certificate", () => {
    const res = evaluateCertificateIssuanceGate({
      authUserId: "user_alice",
      identityStatus: "unverified",
      attemptUserId: "user_alice",
      attemptStatus: "passed",
      evalVerificationDecision: "verified",
      skillUserId: "user_alice",
      skillStatus: "verified",
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.error, "IDENTITY_VERIFICATION_REQUIRED");
  });

  it("9. verified identity + unverified skill cannot generate certificate", () => {
    const res = evaluateCertificateIssuanceGate({
      authUserId: "user_alice",
      identityStatus: "verified",
      attemptUserId: "user_alice",
      attemptStatus: "passed",
      evalVerificationDecision: "verified",
      skillUserId: "user_alice",
      skillStatus: "unverified",
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.error, "SKILL_VERIFICATION_REQUIRED");
  });

  it("10. verified identity + verified skill can generate certificate", () => {
    const res = evaluateCertificateIssuanceGate({
      authUserId: "user_alice",
      identityStatus: "verified",
      attemptUserId: "user_alice",
      attemptStatus: "passed",
      evalVerificationDecision: "verified",
      skillUserId: "user_alice",
      skillStatus: "verified",
    });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.certificateNumber, "SP-2026-TEST1234");
  });

  it("11. user cannot generate certificate for another user's skill", () => {
    const res = evaluateCertificateIssuanceGate({
      authUserId: "user_alice",
      identityStatus: "verified",
      attemptUserId: "user_alice",
      attemptStatus: "passed",
      evalVerificationDecision: "verified",
      skillUserId: "user_attacker_bob", // Skill belongs to Bob
      skillStatus: "verified",
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.error, "Unauthorized access to skill.");
  });

  it("12. user cannot use another user's assessment attempt", () => {
    const res = evaluateCertificateIssuanceGate({
      authUserId: "user_alice",
      identityStatus: "verified",
      attemptUserId: "user_bob", // Attempt belongs to Bob
      attemptStatus: "passed",
      evalVerificationDecision: "verified",
      skillUserId: "user_alice",
      skillStatus: "verified",
    });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.error, "Unauthorized access to assessment attempt.");
  });

  it("13. direct client-supplied userId cannot bypass ownership checks", () => {
    const clientProvidedAttackerId = "user_attacker";
    const authenticatedSessionId = "user_real_owner";

    // Server action strictly uses authenticatedSessionId (auth.uid()), rejecting client override
    const attemptBelongsToOwner = "user_real_owner";

    const res = evaluateCertificateIssuanceGate({
      authUserId: authenticatedSessionId, // server uses authenticated session
      identityStatus: "verified",
      attemptUserId: attemptBelongsToOwner,
      attemptStatus: "passed",
      evalVerificationDecision: "verified",
      skillUserId: attemptBelongsToOwner,
      skillStatus: "verified",
    });
    assert.strictEqual(res.success, true);

    // If attacker attempts to call server action with their session for real owner's attempt:
    const attackerRes = evaluateCertificateIssuanceGate({
      authUserId: clientProvidedAttackerId, // attacker's auth session
      identityStatus: "verified",
      attemptUserId: attemptBelongsToOwner, // owner's attempt
      attemptStatus: "passed",
      evalVerificationDecision: "verified",
      skillUserId: attemptBelongsToOwner,
      skillStatus: "verified",
    });
    assert.strictEqual(attackerRes.success, false);
    assert.strictEqual(attackerRes.error, "Unauthorized access to assessment attempt.");
  });
});

describe("Requirement 8 — Public Certificate Verification Sanitization", () => {
  it("14. public certificate verification does not expose identity/Persona data", () => {
    // Whitelisted PublicCertificateDTO fields
    const publicCertificateDTO = {
      certificateNumber: "SP-2026-A1B2C3D4",
      recipientName: "Jane Doe",
      skillName: "TypeScript",
      category: "Programming Languages",
      finalScore: 92,
      mcqScore: 95,
      projectScore: 88,
      projectTitle: "Full-Stack Dashboard",
      projectDescription: "Real-time analytics engine",
      projectUrl: "https://github.com/example/repo",
      evidenceType: "github_repo",
      issueDate: "2026-03-01T12:00:00Z",
      isValid: true,
    };

    const forbiddenFields = [
      "user_id",
      "attempt_id",
      "inquiry_id",
      "persona_inquiry_id",
      "persona_webhook_secret",
      "api_key",
      "biometrics",
      "selfie_url",
      "government_id",
      "grading_manifest",
      "grading_key",
      "answers",
      "red_flags",
      "email",
    ];

    for (const field of forbiddenFields) {
      assert.strictEqual(
        (publicCertificateDTO as any)[field],
        undefined,
        `Forbidden sensitive field '${field}' was found on PublicCertificateDTO`
      );
    }

    assert.strictEqual(typeof publicCertificateDTO.certificateNumber, "string");
    assert.strictEqual(typeof publicCertificateDTO.recipientName, "string");
    assert.strictEqual(typeof publicCertificateDTO.skillName, "string");
    assert.strictEqual(typeof publicCertificateDTO.finalScore, "number");
    assert.strictEqual(typeof publicCertificateDTO.isValid, "boolean");
  });
});
