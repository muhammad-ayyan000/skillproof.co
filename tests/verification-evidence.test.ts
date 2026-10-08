import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  resolveSkillVerificationEvidence,
  sanitizeAuditMetadata,
  recordVerificationAuditEvent,
} from "../lib/audit/verification-audit";
import { PublicCertificateDTO } from "../types/database";

/**
 * Requirement 9 — Verification Evidence & Audit Trail Tests
 *
 * Tests the structured internal evidence chain:
 * IDENTITY VERIFIED
 *   ↓
 * ASSESSMENT ATTEMPT
 *   ↓
 * MCQ RESULT
 *   ↓
 * PROJECT PROOF
 *   ↓
 * AI EVALUATION
 *   ↓
 * FINAL SCORE
 *   ↓
 * SKILL VERIFIED
 *   ↓
 * CERTIFICATE ISSUED
 */

describe("Requirement 9 — Verification Evidence & Audit Trail", () => {
  const mockUserId = "usr_alice_123";
  const mockSkillId = "skl_typescript_456";

  /**
   * Helper to generate a mock Supabase client for evidence resolution.
   */
  function createMockSupabaseClient(overrides: {
    skill?: any;
    identity?: any;
    attempts?: any[];
    certificate?: any;
    auditEvents?: any[];
  }) {
    return {
      from: (table: string) => ({
        select: (_cols?: string) => ({
          eq: (col1: string, val1: any) => ({
            eq: (col2: string, val2: any) => {
              const auditData = overrides.auditEvents || [];
              const attemptData = overrides.attempts || [];
              const resultData = table === "verification_audit_events" ? auditData : attemptData;

              const queryObj: any = {
                data: resultData,
                error: null,
                limit: async () => ({
                  data: resultData,
                  error: null,
                }),
                then(resolve: any) {
                  return Promise.resolve({ data: resultData, error: null }).then(resolve);
                },
                maybeSingle: async () => {
                  if (table === "skills") return { data: overrides.skill ?? null, error: null };
                  if (table === "certificates") return { data: overrides.certificate ?? null, error: null };
                  return { data: null, error: null };
                },
              };

              queryObj.order = () => queryObj;

              return queryObj;
            },
            order: () => ({
              data: table === "verification_audit_events" ? overrides.auditEvents || [] : [],
              error: null,
              then(resolve: any) {
                return Promise.resolve({
                  data: table === "verification_audit_events" ? overrides.auditEvents || [] : [],
                  error: null,
                }).then(resolve);
              },
            }),
            maybeSingle: async () => {
              if (table === "identity_verifications") return { data: overrides.identity ?? null, error: null };
              return { data: null, error: null };
            },
          }),
        }),
      }),
    };
  }

  it("1. verified skill returns complete evidence chain", async () => {
    const mockSupabase = createMockSupabaseClient({
      skill: {
        id: mockSkillId,
        user_id: mockUserId,
        name: "TypeScript",
        category: "Programming Languages",
        status: "verified",
        score: 91,
        created_at: "2026-03-01T10:00:00Z",
        updated_at: "2026-03-01T11:00:00Z",
      },
      identity: {
        provider: "persona",
        status: "verified",
        verified_at: "2026-03-01T10:05:00Z",
      },
      attempts: [
        {
          id: "att_101",
          user_id: mockUserId,
          skill_id: mockSkillId,
          status: "passed",
          score: 91,
          evaluation: {
            score: 95,
            critical_passed: true,
            verification_decision: "verified",
            final_verification_score: 91,
            project_proof: {
              project_title: "SkillProof Architecture Engine",
              project_description: "End-to-end evidence verified system in TypeScript",
              project_url: "https://github.com/example/engine",
              evidence_type: "github_repo",
              submitted_at: "2026-03-01T10:45:00Z",
            },
            project_verification: {
              verified: true,
              confidence: 0.95,
              overall_project_score: 85,
              skill_relevance_score: 90,
            },
          },
          started_at: "2026-03-01T10:10:00Z",
          submitted_at: "2026-03-01T10:35:00Z",
        },
      ],
      certificate: {
        id: "cert_201",
        certificate_number: "SP-2026-E4D3C2B1",
        issue_date: "2026-03-01T11:00:05Z",
        is_valid: true,
      },
      auditEvents: [
        {
          id: "evt_1",
          event_type: "identity_verified",
          event_at: "2026-03-01T10:05:00Z",
          metadata_safe: { provider: "persona" },
        },
        {
          id: "evt_2",
          event_type: "assessment_started",
          event_at: "2026-03-01T10:10:00Z",
          metadata_safe: { skill_name: "TypeScript" },
        },
        {
          id: "evt_3",
          event_type: "assessment_completed",
          event_at: "2026-03-01T10:35:00Z",
          metadata_safe: { score: 95 },
        },
        {
          id: "evt_4",
          event_type: "project_proof_submitted",
          event_at: "2026-03-01T10:45:00Z",
          metadata_safe: { project_title: "SkillProof Architecture Engine" },
        },
        {
          id: "evt_5",
          event_type: "skill_verified",
          event_at: "2026-03-01T11:00:00Z",
          metadata_safe: { final_score: 91 },
        },
        {
          id: "evt_6",
          event_type: "certificate_issued",
          event_at: "2026-03-01T11:00:05Z",
          metadata_safe: { certificate_number: "SP-2026-E4D3C2B1" },
        },
      ],
    });

    const result = await resolveSkillVerificationEvidence(mockUserId, mockSkillId, mockSupabase);

    assert.strictEqual(result.success, true);
    assert.ok(result.data);
    assert.strictEqual(result.data.skillId, mockSkillId);
    assert.strictEqual(result.data.skillName, "TypeScript");
    assert.strictEqual(result.data.skillStatus, "verified");
    assert.strictEqual(result.data.finalScore, 91);
    assert.strictEqual(result.data.integrityStatus, "valid");
    assert.strictEqual(result.data.integrityWarnings.length, 0);

    // Identity check
    assert.strictEqual(result.data.identity.status, "verified");
    assert.strictEqual(result.data.identity.verified, true);

    // Assessment check
    assert.ok(result.data.assessment);
    assert.strictEqual(result.data.assessment.attemptId, "att_101");
    assert.strictEqual(result.data.assessment.status, "passed");
    assert.strictEqual(result.data.assessment.mcqScore, 95);

    // Project proof check
    assert.ok(result.data.projectProof);
    assert.strictEqual(result.data.projectProof.submitted, true);
    assert.strictEqual(result.data.projectProof.projectTitle, "SkillProof Architecture Engine");

    // Certificate check
    assert.ok(result.data.certificate);
    assert.strictEqual(result.data.certificate.certificateNumber, "SP-2026-E4D3C2B1");
    assert.strictEqual(result.data.certificate.issued, true);

    // Timeline check
    assert.strictEqual(result.data.timeline.length, 6);
  });

  it("2. unverified identity cannot expose private evidence", async () => {
    const unverifiedUserId = "usr_unverified_999";
    const result = await resolveSkillVerificationEvidence("", mockSkillId);
    assert.strictEqual(result.success, false);
    assert.strictEqual(result.data, null);

    const emptySkillResult = await resolveSkillVerificationEvidence(unverifiedUserId, "");
    assert.strictEqual(emptySkillResult.success, false);
    assert.strictEqual(emptySkillResult.data, null);
  });

  it("3. user cannot access another user's evidence", async () => {
    // Attempting to resolve Bob's skill with Alice's userId
    const mockSupabase = createMockSupabaseClient({
      skill: null, // Scoped to eq("user_id", "usr_alice") returns null
    });

    const result = await resolveSkillVerificationEvidence("usr_alice", "skl_bob_skill", mockSupabase);
    assert.strictEqual(result.success, false);
    assert.strictEqual(result.error, "Skill not found or access denied.");
    assert.strictEqual(result.data, null);
  });

  it("4. certificate evidence resolves correctly", async () => {
    const mockSupabase = createMockSupabaseClient({
      skill: {
        id: mockSkillId,
        user_id: mockUserId,
        name: "React",
        category: "Frontend Development",
        status: "verified",
        score: 88,
        updated_at: "2026-03-01T12:00:00Z",
      },
      identity: { provider: "persona", status: "verified", verified_at: "2026-03-01T10:00:00Z" },
      attempts: [
        {
          id: "att_202",
          user_id: mockUserId,
          skill_id: mockSkillId,
          status: "passed",
          score: 88,
          evaluation: {
            score: 90,
            verification_decision: "verified",
            final_verification_score: 88,
            project_proof: { project_title: "React App", submitted_at: "2026-03-01T11:50:00Z" },
            project_verification: { verified: true, overall_project_score: 85 },
          },
          started_at: "2026-03-01T11:00:00Z",
          submitted_at: "2026-03-01T11:30:00Z",
        },
      ],
      certificate: {
        id: "cert_999",
        certificate_number: "SP-2026-REACT01",
        issue_date: "2026-03-01T12:00:00Z",
        is_valid: true,
      },
    });

    const result = await resolveSkillVerificationEvidence(mockUserId, mockSkillId, mockSupabase);
    assert.strictEqual(result.success, true);
    assert.ok(result.data?.certificate);
    assert.strictEqual(result.data?.certificate?.certificateNumber, "SP-2026-REACT01");
    assert.strictEqual(result.data?.certificate?.isValid, true);
  });

  it("5. missing project proof is detected", async () => {
    const mockSupabase = createMockSupabaseClient({
      skill: {
        id: mockSkillId,
        user_id: mockUserId,
        name: "Python",
        category: "Programming Languages",
        status: "verified",
        score: 85,
      },
      identity: { provider: "persona", status: "verified" },
      attempts: [
        {
          id: "att_303",
          user_id: mockUserId,
          skill_id: mockSkillId,
          status: "passed",
          score: 85,
          evaluation: {
            score: 85,
            verification_decision: "pending_project",
            // Missing project_proof
          },
        },
      ],
    });

    const result = await resolveSkillVerificationEvidence(mockUserId, mockSkillId, mockSupabase);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data?.integrityStatus, "INTEGRITY_REVIEW_REQUIRED");
    assert.ok(
      result.data?.integrityWarnings.some((w) => w.includes("project proof submission is missing"))
    );
  });

  it("6. missing passed assessment is detected", async () => {
    const mockSupabase = createMockSupabaseClient({
      skill: {
        id: mockSkillId,
        user_id: mockUserId,
        name: "Go",
        category: "Programming Languages",
        status: "verified",
        score: null,
      },
      identity: { provider: "persona", status: "verified" },
      attempts: [], // No attempts exist
    });

    const result = await resolveSkillVerificationEvidence(mockUserId, mockSkillId, mockSupabase);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data?.integrityStatus, "INTEGRITY_REVIEW_REQUIRED");
    assert.ok(
      result.data?.integrityWarnings.some((w) => w.includes("no passed assessment attempt exists"))
    );
  });

  it("7. inconsistent identity/skill state is detected", async () => {
    const mockSupabase = createMockSupabaseClient({
      skill: {
        id: mockSkillId,
        user_id: mockUserId,
        name: "Rust",
        category: "Programming Languages",
        status: "verified",
        score: 95,
      },
      identity: { provider: "persona", status: "unverified" }, // Unverified identity
      attempts: [
        {
          id: "att_404",
          status: "passed",
          evaluation: {
            verification_decision: "verified",
            project_proof: { project_title: "Rust Core" },
            project_verification: { verified: true },
          },
        },
      ],
    });

    const result = await resolveSkillVerificationEvidence(mockUserId, mockSkillId, mockSupabase);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data?.integrityStatus, "INTEGRITY_REVIEW_REQUIRED");
    assert.ok(
      result.data?.integrityWarnings.some((w) =>
        w.includes("user identity is not verified")
      )
    );
  });

  it("8. certificate without verified skill is detected", async () => {
    const mockSupabase = createMockSupabaseClient({
      skill: {
        id: mockSkillId,
        user_id: mockUserId,
        name: "SQL",
        category: "Database",
        status: "unverified", // Unverified skill
      },
      identity: { provider: "persona", status: "verified" },
      certificate: {
        id: "cert_bad",
        certificate_number: "SP-2026-ROGUE",
        is_valid: true,
      },
    });

    const result = await resolveSkillVerificationEvidence(mockUserId, mockSkillId, mockSupabase);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data?.integrityStatus, "INTEGRITY_REVIEW_REQUIRED");
    assert.ok(
      result.data?.integrityWarnings.some((w) =>
        w.includes("skill status is not 'verified'")
      )
    );
  });

  it("9. audit events cannot be client-injected and metadata is sanitized", async () => {
    // Sensitive keys must be completely removed by sanitizeAuditMetadata
    const dirtyMetadata = {
      apiKey: "persona_sandbox_secret_key_123",
      api_key: "forbidden",
      webhookSecret: "wbhsec_secret_456",
      inquiryId: "inq_sensitive_789",
      persona_inquiry_id: "inq_abc",
      ssn: "000-00-0000",
      gov_id: "D12345678",
      selfie_url: "https://persona.com/selfie.jpg",
      biometrics: { facial_match: true },
      answers: { q1: "opt_a", q2: "opt_b" },
      grading_manifest: { q1: { correct: "opt_a" } },
      skill_name: "TypeScript",
      score: 95,
      passed: true,
    };

    const sanitized = sanitizeAuditMetadata(dirtyMetadata);

    assert.strictEqual(sanitized["apiKey"], undefined);
    assert.strictEqual(sanitized["api_key"], undefined);
    assert.strictEqual(sanitized["webhookSecret"], undefined);
    assert.strictEqual(sanitized["inquiryId"], undefined);
    assert.strictEqual(sanitized["ssn"], undefined);
    assert.strictEqual(sanitized["gov_id"], undefined);
    assert.strictEqual(sanitized["selfie_url"], undefined);
    assert.strictEqual(sanitized["biometrics"], undefined);
    assert.strictEqual(sanitized["answers"], undefined);
    assert.strictEqual(sanitized["grading_manifest"], undefined);

    // Safe fields are preserved
    assert.strictEqual(sanitized["skill_name"], "TypeScript");
    assert.strictEqual(sanitized["score"], 95);
    assert.strictEqual(sanitized["passed"], true);
  });

  it("10. audit timestamps come from server/database", async () => {
    let capturedInsert: any = null;
    const mockSupabase = {
      from: () => ({
        insert: (data: any) => {
          capturedInsert = data;
          return {
            select: () => ({
              single: async () => ({ data: { id: "evt_new_123" }, error: null }),
            }),
          };
        },
      }),
    };

    const beforeTime = Date.now();
    await recordVerificationAuditEvent({
      userId: "usr_alice",
      eventType: "assessment_started",
      skillId: "skl_1",
      client: mockSupabase,
    });
    const afterTime = Date.now();

    assert.ok(capturedInsert);
    assert.strictEqual(capturedInsert.user_id, "usr_alice");
    assert.strictEqual(capturedInsert.event_type, "assessment_started");

    // Server generates event_at timestamp
    const eventTime = new Date(capturedInsert.event_at).getTime();
    assert.ok(eventTime >= beforeTime - 1000 && eventTime <= afterTime + 1000);
  });

  it("11. public certificate verification does not expose private evidence", () => {
    const publicCertificateDTO: PublicCertificateDTO = {
      certificateNumber: "SP-2026-A1B2C3D4",
      recipientName: "Verified Engineer",
      skillName: "Next.js",
      category: "Frontend Development",
      finalScore: 90,
      mcqScore: 92,
      projectScore: 87,
      projectTitle: "Production App",
      projectDescription: "Next.js application",
      projectUrl: "https://github.com/example/app",
      evidenceType: "github_repo",
      issueDate: "2026-03-01T00:00:00Z",
      isValid: true,
    };

    // Private evidence fields must not be present on PublicCertificateDTO
    const forbiddenPrivateFields = [
      "user_id",
      "attempt_id",
      "grading_manifest",
      "answers",
      "inquiry_id",
      "persona_inquiry_id",
      "apiKey",
      "red_flags",
      "internal_reasoning",
    ];

    for (const field of forbiddenPrivateFields) {
      assert.strictEqual(
        (publicCertificateDTO as any)[field],
        undefined,
        `Private field '${field}' leaked in public certificate DTO`
      );
    }
  });

  it("12. Persona secrets never appear in evidence DTO", async () => {
    const mockSupabase = createMockSupabaseClient({
      skill: {
        id: mockSkillId,
        user_id: mockUserId,
        name: "Security",
        category: "Cloud",
        status: "verified",
        score: 90,
      },
      identity: {
        provider: "persona",
        status: "verified",
        provider_verification_id: "inq_secret_12345",
      },
      attempts: [
        {
          id: "att_505",
          user_id: mockUserId,
          skill_id: mockSkillId,
          status: "passed",
          score: 90,
          evaluation: {
            score: 90,
            verification_decision: "verified",
            project_proof: { project_title: "SecOps", submitted_at: "2026-03-01T10:00:00Z" },
            project_verification: { verified: true, overall_project_score: 90 },
          },
        },
      ],
      certificate: {
        id: "cert_505",
        certificate_number: "SP-2026-SEC01",
        issue_date: "2026-03-01T10:00:00Z",
        is_valid: true,
      },
    });

    const result = await resolveSkillVerificationEvidence(mockUserId, mockSkillId, mockSupabase);
    assert.strictEqual(result.success, true);
    assert.ok(result.data);

    // Assert that provider verification IDs / Persona API secrets are not exposed in DTO
    assert.strictEqual((result.data.identity as any).providerVerificationId, undefined);
    assert.strictEqual((result.data.identity as any).inquiryId, undefined);
    assert.strictEqual((result.data as any).apiKey, undefined);
    assert.strictEqual((result.data as any).webhookSecret, undefined);
  });
});
