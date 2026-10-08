import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import {
  verifyPersonaSignature,
  parsePersonaWebhookPayload,
  isSafeStatusTransition,
  processPersonaWebhookEvent,
  PERSONA_EVENT_TO_NORMALIZED_STATUS,
} from "../lib/identity/persona-webhook";

describe("Persona Webhook Signature & Event Verification", () => {
  const testSecret = "test_webhook_secret_key_123456789";

  function createTestSignature(rawBody: string, secret: string, timestamp?: number): string {
    const t = timestamp || Math.floor(Date.now() / 1000);
    const hmac = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
    return `t=${t},v1=${hmac}`;
  }

  it("5. rejects invalid webhook signature", () => {
    const rawBody = JSON.stringify({ data: { id: "evt_123", attributes: { name: "inquiry.approved" } } });
    
    // Missing signature
    const resNoSig = verifyPersonaSignature(rawBody, null, testSecret);
    assert.strictEqual(resNoSig.valid, false);
    assert.strictEqual(resNoSig.reason, "missing_signature");

    // Missing secret
    const resNoSecret = verifyPersonaSignature(rawBody, "t=123,v1=abc", "");
    assert.strictEqual(resNoSecret.valid, false);
    assert.strictEqual(resNoSecret.reason, "missing_secret");

    // Invalid signature value
    const resBadSig = verifyPersonaSignature(rawBody, "t=123,v1=deadbeefdeadbeef", testSecret);
    assert.strictEqual(resBadSig.valid, false);
    assert.strictEqual(resBadSig.reason, "invalid_signature");
  });

  it("validates authentic Persona webhook signature", () => {
    const rawBody = JSON.stringify({ data: { id: "evt_123", attributes: { name: "inquiry.approved" } } });
    const signature = createTestSignature(rawBody, testSecret);

    const res = verifyPersonaSignature(rawBody, signature, testSecret);
    assert.strictEqual(res.valid, true);
  });

  it("6. duplicate webhook event is idempotent", async () => {
    const eventId = `evt_idempotent_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const mockDb: any[] = [];
    const mockWebhookDb: any[] = [];

    const mockSupabase = {
      from: (table: string) => ({
        select: () => ({
          eq: (col: string, val: any) => ({
            maybeSingle: async () => {
              if (table === "identity_webhook_events") {
                const found = mockWebhookDb.find((r) => r.event_id === val);
                return { data: found || null, error: null };
              }
              if (table === "identity_verifications") {
                const found = mockDb.find((r) => r.user_id === val || r.provider_verification_id === val);
                return { data: found || null, error: null };
              }
              return { data: null, error: null };
            },
          }),
        }),
        insert: async (row: any) => {
          if (table === "identity_webhook_events") {
            mockWebhookDb.push(row);
          } else if (table === "identity_verifications") {
            mockDb.push(row);
          }
          return { data: row, error: null };
        },
        upsert: async (row: any) => {
          mockDb.push(row);
          return { data: row, error: null };
        },
        update: (row: any) => ({
          eq: async () => {
            return { data: row, error: null };
          },
        }),
      }),
    };

    const event = {
      eventId,
      eventName: "inquiry.approved",
      inquiryId: "inq_test_123",
      referenceId: "user_test_456",
      eventCreatedAt: new Date().toISOString(),
    };

    // First process
    const res1 = await processPersonaWebhookEvent(event, mockSupabase);
    assert.strictEqual(res1.success, true);
    assert.strictEqual(res1.duplicate, undefined);

    // Second process (same eventId) -> must report duplicate
    const res2 = await processPersonaWebhookEvent(event, mockSupabase);
    assert.strictEqual(res2.success, true);
    assert.strictEqual(res2.duplicate, true);
  });

  it("7. approved webhook marks user verified", () => {
    assert.strictEqual(PERSONA_EVENT_TO_NORMALIZED_STATUS["inquiry.approved"], "verified");

    const transition = isSafeStatusTransition("pending", "verified");
    assert.strictEqual(transition.safe, true);
  });

  it("8. rejected webhook marks user rejected", () => {
    assert.strictEqual(PERSONA_EVENT_TO_NORMALIZED_STATUS["inquiry.declined"], "rejected");
    assert.strictEqual(PERSONA_EVENT_TO_NORMALIZED_STATUS["inquiry.failed"], "rejected");
    assert.strictEqual(PERSONA_EVENT_TO_NORMALIZED_STATUS["inquiry.expired"], "rejected");

    const transition = isSafeStatusTransition("pending", "rejected");
    assert.strictEqual(transition.safe, true);
  });

  it("9. needs-review webhook marks user needs_review", () => {
    assert.strictEqual(PERSONA_EVENT_TO_NORMALIZED_STATUS["inquiry.marked-for-review"], "needs_review");

    const transition = isSafeStatusTransition("pending", "needs_review");
    assert.strictEqual(transition.safe, true);
  });

  it("enforces monotonic state transitions (cannot downgrade verified)", () => {
    const verifiedToPending = isSafeStatusTransition("verified", "pending");
    assert.strictEqual(verifiedToPending.safe, false);

    const verifiedToRejected = isSafeStatusTransition("verified", "rejected");
    assert.strictEqual(verifiedToRejected.safe, false);

    const verifiedToNeedsReview = isSafeStatusTransition("verified", "needs_review");
    assert.strictEqual(verifiedToNeedsReview.safe, false);

    const needsReviewToPending = isSafeStatusTransition("needs_review", "pending");
    assert.strictEqual(needsReviewToPending.safe, false);
  });

  it("parses Persona JSON:API payload safely without PII storage", () => {
    const samplePayload = {
      data: {
        id: "evt_test_789",
        type: "event",
        attributes: {
          name: "inquiry.approved",
          "created-at": "2026-03-01T12:00:00Z",
          payload: {
            data: {
              id: "inq_999",
              attributes: {
                status: "approved",
                "reference-id": "user_abc_123",
              },
            },
          },
        },
      },
    };

    const parsed = parsePersonaWebhookPayload(JSON.stringify(samplePayload));
    assert.strictEqual(parsed.success, true);
    assert.strictEqual(parsed.event?.eventId, "evt_test_789");
    assert.strictEqual(parsed.event?.eventName, "inquiry.approved");
    assert.strictEqual(parsed.event?.inquiryId, "inq_999");
    assert.strictEqual(parsed.event?.referenceId, "user_abc_123");
  });
});
