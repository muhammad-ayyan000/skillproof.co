import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PersonaIdentityVerificationProvider } from "../lib/identity/persona-provider";
import { IdentityVerificationService } from "../lib/identity/service";
import { ProviderConfigurationError, InvalidUserError } from "../lib/identity/types";

describe("Persona Provider & Session Management", () => {
  const dummyApiKey = "persona_sandbox_test_key_abc123";
  const dummyTemplateId = "itmpl_test_template_456";
  const dummyWebhookSecret = "wbhsec_test_secret_789";

  it("fails when required environment configuration is missing", () => {
    const providerWithoutKey = new PersonaIdentityVerificationProvider({
      apiKey: "",
      templateId: dummyTemplateId,
    });

    assert.throws(() => {
      (providerWithoutKey as any).ensureConfigured();
    }, ProviderConfigurationError);
  });

  it("1. authenticated user can request verification & 4. one-time link is returned", async () => {
    // Setup mock global fetch for Persona API
    const origFetch = global.fetch;
    const mockInquiryId = "inq_test_create_123";
    const mockOneTimeUrl = "https://withpersona.com/verify?otl=sample_one_time_token_xyz";

    global.fetch = async (url: any, init: any): Promise<Response> => {
      const urlStr = String(url);
      if (urlStr.includes("/api/v1/inquiries") && !urlStr.includes("/generate-one-time-link")) {
        return new Response(
          JSON.stringify({
            data: {
              id: mockInquiryId,
              attributes: {
                status: "created",
                "created-at": new Date().toISOString(),
              },
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (urlStr.includes("/generate-one-time-link")) {
        return new Response(
          JSON.stringify({
            meta: {
              "one-time-link": mockOneTimeUrl,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    process.env.PERSONA_WEBHOOK_SECRET = dummyWebhookSecret;

    try {
      const provider = new PersonaIdentityVerificationProvider({
        apiKey: dummyApiKey,
        templateId: dummyTemplateId,
      });

      const mockDb: any[] = [];
      const mockSupabase = {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
          upsert: () => ({
            select: () => ({
              single: async () => ({
                data: { id: "rec_123", user_id: "user_alice", status: "pending" },
                error: null,
              }),
            }),
          }),
        }),
      };

      const service = new IdentityVerificationService(provider, mockSupabase);
      const session = await service.createSession("user_alice");

      assert.strictEqual(session.userId, "user_alice");
      assert.strictEqual(session.provider, "persona");
      assert.strictEqual(session.providerVerificationId, mockInquiryId);
      assert.strictEqual(session.status, "pending");
      assert.strictEqual(session.verificationUrl, mockOneTimeUrl);
      // Ensure no secrets leaked
      assert.strictEqual((session as any).apiKey, undefined);
      assert.strictEqual((session as any).sessionToken, undefined);
    } finally {
      global.fetch = origFetch;
    }
  });

  it("2. unauthenticated / invalid user cannot request verification", async () => {
    const provider = new PersonaIdentityVerificationProvider({
      apiKey: dummyApiKey,
      templateId: dummyTemplateId,
    });
    const service = new IdentityVerificationService(provider);

    await assert.rejects(async () => {
      await service.createSession("");
    }, InvalidUserError);

    await assert.rejects(async () => {
      await service.createSession("   ");
    }, InvalidUserError);
  });

  it("3. pending inquiry can be resumed with a fresh one-time link", async () => {
    const origFetch = global.fetch;
    const existingInquiryId = "inq_existing_pending_789";
    const freshOneTimeUrl = "https://withpersona.com/verify?otl=fresh_resume_token_999";

    global.fetch = async (url: any): Promise<Response> => {
      const urlStr = String(url);
      if (urlStr.includes(`/api/v1/inquiries/${existingInquiryId}/generate-one-time-link`)) {
        return new Response(
          JSON.stringify({
            meta: {
              "one-time-link": freshOneTimeUrl,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    process.env.PERSONA_WEBHOOK_SECRET = dummyWebhookSecret;

    try {
      const provider = new PersonaIdentityVerificationProvider({
        apiKey: dummyApiKey,
        templateId: dummyTemplateId,
      });

      const mockSupabase = {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "rec_existing_1",
                  user_id: "user_bob",
                  provider: "persona",
                  provider_verification_id: existingInquiryId,
                  status: "pending",
                  created_at: new Date().toISOString(),
                },
                error: null,
              }),
            }),
          }),
        }),
      };

      const service = new IdentityVerificationService(provider, mockSupabase);
      const session = await service.createSession("user_bob");

      assert.strictEqual(session.userId, "user_bob");
      assert.strictEqual(session.providerVerificationId, existingInquiryId);
      assert.strictEqual(session.status, "pending");
      assert.strictEqual(session.verificationUrl, freshOneTimeUrl);
    } finally {
      global.fetch = origFetch;
    }
  });
});
