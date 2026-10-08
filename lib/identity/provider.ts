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
 * Defaults to "mock" if not specified or unrecognized.
 */
export function getIdentityVerificationProvider(
  providerOverride?: string
): IdentityVerificationProvider {
  const providerName = (
    providerOverride ||
    process.env.IDENTITY_VERIFICATION_PROVIDER ||
    "mock"
  )
    .toLowerCase()
    .trim();

  switch (providerName) {
    case "persona": {
      const { PersonaIdentityVerificationProvider } = require("./persona-provider");
      return new PersonaIdentityVerificationProvider();
    }
    case "mock":
    default:
      return new MockIdentityVerificationProvider();
  }
}
