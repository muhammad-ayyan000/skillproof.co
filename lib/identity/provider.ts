/**
 * Identity Verification Provider Interface & Implementations
 *
 * Pluggable provider interface for third-party identity verification services
 * (Persona, Stripe Identity, Didit, Veriff, etc.) and a mock provider for testing.
 */

import {
  CreateIdentityVerificationSessionParams,
  IdentityVerificationSession,
  IdentityVerificationStatusResult,
  IdentityVerificationWebhookResult,
  ProviderConfigurationError,
} from "./types";

/**
 * Contract that all identity verification providers must implement.
 */
export interface IdentityVerificationProvider {
  /**
   * Identifier name of the provider (e.g. 'mock', 'persona', 'stripe_identity').
   */
  readonly name: string;

  /**
   * Initializes a new identity verification session for an authenticated user.
   */
  createVerificationSession(
    params: CreateIdentityVerificationSessionParams
  ): Promise<IdentityVerificationSession>;

  /**
   * Retrieves the current verification status for a verification session by provider verification ID.
   */
  getVerificationStatus(
    providerVerificationId: string
  ): Promise<IdentityVerificationStatusResult>;

  /**
   * Processes and validates an inbound webhook request from the verification provider.
   */
  handleWebhook(
    request: unknown,
    headers?: Record<string, string | string[] | undefined>
  ): Promise<IdentityVerificationWebhookResult>;
}

/**
 * Mock identity verification provider.
 *
 * Used for development, testing, and initial architecture validation.
 * MUST NOT be used to mark real users as verified.
 * Always returns 'pending' and deterministic development session structures.
 */
export class MockIdentityVerificationProvider implements IdentityVerificationProvider {
  readonly name = "mock";

  async createVerificationSession(
    params: CreateIdentityVerificationSessionParams
  ): Promise<IdentityVerificationSession> {
    const now = new Date().toISOString();
    const sanitizedUserId = params.userId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16);
    const providerVerificationId = `mock_verif_${sanitizedUserId}_${Date.now()}`;
    const id = `mock_sess_${Date.now()}`;

    return {
      id,
      userId: params.userId,
      provider: this.name,
      providerVerificationId,
      status: "pending",
      verificationUrl: `https://verify.skillproof.internal/mock-session?providerVerificationId=${encodeURIComponent(providerVerificationId)}`,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      createdAt: now,
    };
  }

  async getVerificationStatus(
    providerVerificationId: string
  ): Promise<IdentityVerificationStatusResult> {
    return {
      providerVerificationId,
      status: "pending",
    };
  }

  async handleWebhook(
    _request: unknown,
    _headers?: Record<string, string | string[] | undefined>
  ): Promise<IdentityVerificationWebhookResult> {
    return {
      handled: true,
      provider: this.name,
      eventType: "mock.session.updated",
      status: "pending",
    };
  }
}

export { PersonaIdentityVerificationProvider } from "./persona-provider";

/**
 * Resolves the configured identity verification provider.
 * Selection is environment-variable driven via IDENTITY_VERIFICATION_PROVIDER.
 *
 * Production Rules:
 * - Production (process.env.NODE_ENV === 'production') defaults strictly to 'persona'.
 * - Mock provider is strictly prohibited in production unless explicitly enabled via
 *   ALLOW_MOCK_IDENTITY="true" or ENABLE_MOCK_IDENTITY="true".
 * - If Persona is selected (or defaulted to in production) and Persona configuration is missing,
 *   it throws a clear server-side ProviderConfigurationError rather than silently falling back to mock.
 */
export function getIdentityVerificationProvider(
  providerOverride?: string
): IdentityVerificationProvider {
  const isProduction = process.env.NODE_ENV === "production";
  const explicitMockEnabled =
    process.env.ENABLE_MOCK_IDENTITY === "true" ||
    process.env.ALLOW_MOCK_IDENTITY === "true";

  const rawConfiguredProvider = (
    providerOverride ||
    process.env.IDENTITY_VERIFICATION_PROVIDER ||
    ""
  )
    .toLowerCase()
    .trim();

  let targetProviderName: string;

  if (rawConfiguredProvider) {
    targetProviderName = rawConfiguredProvider;
  } else if (isProduction) {
    // Production environment ALWAYS defaults to persona
    targetProviderName = "persona";
  } else if (
    process.env.PERSONA_API_KEY &&
    process.env.PERSONA_INQUIRY_TEMPLATE_ID
  ) {
    // Development environment with Persona API key set defaults to persona
    targetProviderName = "persona";
  } else {
    // Non-production default fallback
    targetProviderName = "mock";
  }

  // Security Gate: Prevent mock provider in production unless explicitly authorized
  if (targetProviderName === "mock" && isProduction && !explicitMockEnabled) {
    throw new ProviderConfigurationError(
      "Mock identity verification provider is strictly prohibited in production environments. Set IDENTITY_VERIFICATION_PROVIDER=persona and configure PERSONA_API_KEY."
    );
  }

  switch (targetProviderName) {
    case "persona": {
      const { PersonaIdentityVerificationProvider } = require("./persona-provider");
      const provider = new PersonaIdentityVerificationProvider();
      // Ensure Persona is validly configured; throws ProviderConfigurationError if missing required environment variables
      provider.validateConfiguration();
      return provider;
    }

    case "mock":
      return new MockIdentityVerificationProvider();

    default:
      if (isProduction && !explicitMockEnabled) {
        throw new ProviderConfigurationError(
          `Unrecognized identity verification provider '${targetProviderName}' in production.`
        );
      }
      return new MockIdentityVerificationProvider();
  }
}
