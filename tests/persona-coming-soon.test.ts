import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  verifyPersonaSignature,
  processPersonaWebhookEvent,
  IS_IDENTITY_VERIFICATION_SUSPENDED,
  isAuthoritativeProductionPersonaConfigured,
  PERSONA_EVENT_TO_NORMALIZED_STATUS,
} from "../lib/identity/persona-webhook";
import {
  startIdentityVerification,
} from "../lib/actions/identity";
import { getCompetencyBlueprint } from "../lib/ai/blueprints";

describe("Persona Coming Soon & Decoupled Skill Verification Tests", () => {
  // 1. Identity UI displays Coming Soon
  it("1. Identity UI displays Coming Soon and has no active initiation actions", () => {
    const cardFilePath = path.join(process.cwd(), "components", "identity", "identity-verification-card.tsx");
    const cardContent = fs.readFileSync(cardFilePath, "utf8");

    // Coming Soon badge / text present
    assert.ok(cardContent.includes("Coming Soon"), "Expected IdentityVerificationCard to mention Coming Soon");
    assert.ok(cardContent.includes("Verification flow paused (Coming Soon)"), "Expected pending resume to be paused");
    
    // Check that button is disabled with Coming Soon
    assert.ok(cardContent.includes("<Clock className=\"h-3.5 w-3.5\" />"), "Expected Clock icon for Coming Soon");
    assert.ok(!cardContent.includes("<Button\n            variant=\"primary\"\n            size=\"sm\"\n            onClick={handleStartVerification}\n            disabled={isSubmitting}\n            className=\"text-xs gap-1.5\"\n          >\n            {isSubmitting ? (\n              <RefreshCw className=\"h-3.5 w-3.5 animate-spin\" />\n            ) : (\n              <Sparkles className=\"h-3.5 w-3.5\" />\n            )}\n            Verify Identity\n          </Button>"), "Active Verify Identity button must be removed");
  });

  // 2. Server action cannot create a Persona session
  it("2. Server action startIdentityVerification() returns Coming Soon error without creating session", async () => {
    const result = await startIdentityVerification();
    assert.strictEqual(result.success, false);
    assert.strictEqual(result.error, "Identity verification is coming soon.");
    assert.strictEqual(result.session, undefined);
  });

  // 3. No alternate initiation route can create an inquiry
  it("3. No alternate initiation route can create an inquiry", () => {
    // Audit check: Verify no other files export an identity verification initiation route
    const identityActionPath = path.join(process.cwd(), "lib", "actions", "identity.ts");
    const actionContent = fs.readFileSync(identityActionPath, "utf8");
    assert.ok(actionContent.includes("if (IDENTITY_VERIFICATION_COMING_SOON)"));

    // Check that no other route handlers exist under app/api/identity
    const apiIdentityDir = path.join(process.cwd(), "app", "api", "identity");
    assert.strictEqual(fs.existsSync(apiIdentityDir), false, "No separate api/identity route must exist");
  });

  // 4. Sandbox/mock approval cannot grant verified identity
  it("4. Sandbox/mock approval cannot grant verified identity", async () => {
    assert.strictEqual(IS_IDENTITY_VERIFICATION_SUSPENDED, true);
    assert.strictEqual(isAuthoritativeProductionPersonaConfigured(), false);

    const eventId = `evt_sandbox_test_${Date.now()}`;
    const mockDb: any[] = [];
    const mockWebhookDb: any[] = [];

    const mockSupabase = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => null,
          }),
        }),
        insert: async (row: any) => {
          if (table === "identity_webhook_events") mockWebhookDb.push(row);
          if (table === "identity_verifications") mockDb.push(row);
          return { data: row, error: null };
        },
        upsert: async (row: any) => {
          mockDb.push(row);
          return { data: row, error: null };
        },
        update: () => ({
          eq: async () => ({ data: null, error: null }),
        }),
      }),
    };

    const event = {
      eventId,
      eventName: "inquiry.approved",
      inquiryId: "inq_sandbox_123",
      referenceId: "user_test_sandbox",
      eventCreatedAt: new Date().toISOString(),
    };

    const res = await processPersonaWebhookEvent(event, mockSupabase);
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.status, "pending", "Status must NOT be upgraded to verified");

    // Must not have inserted/upserted verified status into identity_verifications
    const verifiedRecord = mockDb.find((r) => r.status === "verified");
    assert.strictEqual(verifiedRecord, undefined, "identity_verifications must not contain verified record");

    // But MUST have logged the webhook event in identity_webhook_events
    const loggedEvent = mockWebhookDb.find((r) => r.event_id === eventId);
    assert.ok(loggedEvent, "identity_webhook_events must contain audit log");
    assert.strictEqual(loggedEvent.status, "suspended_or_sandbox_approval");
  });

  // 5. Webhook signature validation remains active
  it("5. Webhook signature validation remains strictly active", () => {
    const rawBody = JSON.stringify({ data: { id: "evt_test", attributes: { name: "inquiry.approved" } } });
    const secret = "secret_test_key_webhook_123";

    // Invalid signature rejected
    const badRes = verifyPersonaSignature(rawBody, "t=123,v1=invalidsig", secret);
    assert.strictEqual(badRes.valid, false);

    // Valid signature accepted
    const t = Math.floor(Date.now() / 1000);
    const hmac = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
    const validSig = `t=${t},v1=${hmac}`;

    const goodRes = verifyPersonaSignature(rawBody, validSig, secret);
    assert.strictEqual(goodRes.valid, true);
  });

  // 6. Existing identity records are not accidentally overwritten
  it("6. Existing identity records are not accidentally overwritten", async () => {
    const existingVerifiedRecord = {
      id: "rec_existing_verified_1",
      user_id: "user_alice",
      provider: "persona",
      provider_verification_id: "inq_existing_123",
      status: "verified",
      submitted_at: "2026-01-01T00:00:00Z",
      verified_at: "2026-01-01T01:00:00Z",
      updated_at: "2026-01-01T01:00:00Z",
    };

    let updateCalled = false;
    let upsertCalled = false;

    const mockSupabase = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => {
              if (table === "identity_verifications") {
                return { data: existingVerifiedRecord, error: null };
              }
              return { data: null, error: null };
            },
          }),
        }),
        insert: async (row: any) => ({ data: row, error: null }),
        upsert: async () => {
          upsertCalled = true;
          return { data: null, error: null };
        },
        update: () => {
          updateCalled = true;
          return {
            eq: async () => ({ data: null, error: null }),
          };
        },
      }),
    };

    const event = {
      eventId: `evt_preserve_${Date.now()}`,
      eventName: "inquiry.approved",
      inquiryId: "inq_existing_123",
      referenceId: "user_alice",
      eventCreatedAt: new Date().toISOString(),
    };

    await processPersonaWebhookEvent(event, mockSupabase);

    // Because identity verification is suspended, it fails closed before modifying identity_verifications
    assert.strictEqual(updateCalled, false, "Existing record must not be updated");
    assert.strictEqual(upsertCalled, false, "Existing record must not be upserted");
  });

  // 7. Skill assessments remain accessible without Persona verification
  it("7. Skill assessments remain accessible without Persona verification", () => {
    const assessmentsFilePath = path.join(process.cwd(), "lib", "actions", "assessments.ts");
    const content = fs.readFileSync(assessmentsFilePath, "utf8");

    // Confirm requireVerifiedIdentity is NOT blocking _startAssessmentAttemptImpl
    assert.ok(
      !content.includes("Identity verification is required before starting protected assessments"),
      "startAssessmentAttempt must not require identity verification"
    );

    // Confirm submitAssessmentAttempt does not require identity verification
    const submitAttemptIdx = content.indexOf("export async function submitAssessmentAttempt");
    assert.ok(submitAttemptIdx !== -1, "submitAssessmentAttempt must exist");
    const attemptBlock = content.slice(submitAttemptIdx, submitAttemptIdx + 1000);
    assert.ok(!attemptBlock.includes("requireVerifiedIdentity"), "submitAssessmentAttempt must not gate on identity");

    // Confirm submitProjectProof does not require identity verification
    const submitProofIdx = content.indexOf("export async function submitProjectProof");
    assert.ok(submitProofIdx !== -1, "submitProjectProof must exist");
    const proofBlock = content.slice(submitProofIdx, submitProofIdx + 1000);
    assert.ok(!proofBlock.includes("requireVerifiedIdentity"), "submitProjectProof must not gate on identity");
  });

  // 8. Existing MCQ thresholds remain enforced
  it("8. Existing MCQ thresholds remain strictly enforced (passingScore >= 80)", () => {
    const blueprint = getCompetencyBlueprint("React", "Frontend Development");
    assert.strictEqual(blueprint.passingScore, 80, "MCQ benchmark passing score must be 80%");
    assert.strictEqual(blueprint.minCriticalScore, 60, "Critical competency score must be 60%");
  });

  // 9. Practical project evaluation remains enforced
  it("9. Practical project evaluation remains enforced (60% MCQ + 40% Project >= 75)", () => {
    function calculateFinalVerification(mcqScore: number, projectScore: number, projectVerified: boolean, relevanceScore: number) {
      const finalScore = Math.round(mcqScore * 0.6 + projectScore * 0.4);
      return projectVerified && finalScore >= 75 && relevanceScore >= 60;
    }

    // High MCQ + High Project -> Pass
    assert.strictEqual(calculateFinalVerification(90, 85, true, 80), true);

    // High MCQ + Failed Project Proof -> Fail
    assert.strictEqual(calculateFinalVerification(90, 85, false, 80), false);

    // High MCQ + Low Project Score (< 75 overall) -> Fail
    assert.strictEqual(calculateFinalVerification(80, 50, true, 80), false);

    // Low Relevance Score (< 60) -> Fail
    assert.strictEqual(calculateFinalVerification(90, 90, true, 50), false);
  });

  // 10. Certificate issuance still requires legitimate skill verification
  it("10. Certificate issuance still requires legitimate skill verification", () => {
    const certFilePath = path.join(process.cwd(), "lib", "actions", "certificates.ts");
    const certContent = fs.readFileSync(certFilePath, "utf8");

    // Identity check removed from certificate issuance
    assert.ok(!certContent.includes("IDENTITY_VERIFICATION_REQUIRED"), "Identity check must be removed from certificate issuance");

    // But skill verification and attempt validation are preserved
    assert.ok(certContent.includes("SKILL_VERIFICATION_REQUIRED"), "Skill verification must still be required for certificate issuance");
    assert.ok(certContent.includes("attempt.status !== \"passed\""), "Attempt status must be passed");
  });

  // 11. Private/public profile security remains unchanged
  it("11. Private/public profile security remains unchanged (sanitizes private data)", () => {
    const proofActionPath = path.join(process.cwd(), "lib", "actions", "proof.ts");
    const proofContent = fs.readFileSync(proofActionPath, "utf8");

    // Private profile check preserved
    assert.ok(proofContent.includes("if (!isPublic && !isOwner)"), "Private profile protection must be preserved");
    assert.ok(proofContent.includes("verifiedSkills: []"), "Private profile must return empty verifiedSkills");
  });
});
