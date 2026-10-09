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

  it("production cannot silently select mock provider and defaults to Persona", () => {
    const origEnv = process.env.NODE_ENV;
    const origProvider = process.env.IDENTITY_VERIFICATION_PROVIDER;
    const origKey = process.env.PERSONA_API_KEY;
    const origMock = process.env.ENABLE_MOCK_IDENTITY;

    try {
      (process.env as any).NODE_ENV = "production";
      delete process.env.IDENTITY_VERIFICATION_PROVIDER;
      delete process.env.PERSONA_API_KEY;
      delete process.env.ENABLE_MOCK_IDENTITY;

      const { getIdentityVerificationProvider } = require("../lib/identity/provider");

      // Default production without Persona API key must throw ProviderConfigurationError
      assert.throws(() => {
        getIdentityVerificationProvider();
      }, ProviderConfigurationError);

      // Explicitly requesting mock in production without authorization must throw ProviderConfigurationError
      process.env.IDENTITY_VERIFICATION_PROVIDER = "mock";
      assert.throws(() => {
        getIdentityVerificationProvider();
      }, ProviderConfigurationError);
    } finally {
      (process.env as any).NODE_ENV = origEnv;
      if (origProvider) process.env.IDENTITY_VERIFICATION_PROVIDER = origProvider;
      else delete process.env.IDENTITY_VERIFICATION_PROVIDER;
      if (origKey) process.env.PERSONA_API_KEY = origKey;
      else delete process.env.PERSONA_API_KEY;
      if (origMock) process.env.ENABLE_MOCK_IDENTITY = origMock;
      else delete process.env.ENABLE_MOCK_IDENTITY;
    }
  });

  it("Persona verification session returns valid hosted inquiry URL and never mock internal URL", async () => {
    const origFetch = global.fetch;
    const mockInquiryId = "inq_hosted_url_test_456";
    const mockPersonaHostedUrl = "https://withpersona.com/verify?otl=token_persona_valid_123";

    global.fetch = async (url: any): Promise<Response> => {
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
              "one-time-link": mockPersonaHostedUrl,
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
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
          upsert: () => ({
            select: () => ({
              single: async () => ({
                data: { id: "rec_hosted_123", user_id: "user_charlie", status: "pending" },
                error: null,
              }),
            }),
          }),
        }),
      };

      const service = new IdentityVerificationService(provider, mockSupabase);
      const session = await service.createSession("user_charlie");

      assert.strictEqual(session.provider, "persona");
      const url = session.verificationUrl || "";
      assert.ok(url.includes("withpersona.com"));
      assert.doesNotMatch(url, /skillproof\.internal/);
    } finally {
      global.fetch = origFetch;
    }
  });
});
