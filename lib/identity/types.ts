/**
 * Identity Verification Core Domain Types & Error Classes
 *
 * Provider-agnostic domain models, contracts, and error definitions for SkillProof identity verification.
 */

/**
 * Normalized verification statuses compatible with the database schema.
 */
export type IdentityVerificationStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected"
  | "needs_review";

/**
 * Parameters to create a new identity verification session.
 */
export interface CreateIdentityVerificationSessionParams {
  userId: string;
  countryCode?: string;
  returnUrl?: string;
}

/**
 * Provider-independent verification session contract.
 * Safe to return to server-side callers and client-facing responses
 * without exposing underlying provider API keys or sensitive credentials.
 */
export interface IdentityVerificationSession {
  id: string;
  userId: string;
  provider: string;
  providerVerificationId: string;
  status: IdentityVerificationStatus;
  verificationUrl?: string;
  expiresAt?: string;
  createdAt: string;
}

/**
 * Normalized result of an identity verification status check.
 */
export interface IdentityVerificationStatusResult {
  providerVerificationId: string;
  status: IdentityVerificationStatus;
  verifiedName?: string;
  countryCode?: string;
  completedAt?: string;
  rejectionReason?: string;
}

/**
 * Normalized outcome of processing an inbound webhook event from a verification provider.
 */
export interface IdentityVerificationWebhookResult {
  handled: boolean;
  provider: string;
  eventType?: string;
  providerVerificationId?: string;
  userId?: string;
  status?: IdentityVerificationStatus;
  error?: string;
  rawEventId?: string;
}

/**
 * Database record representation in public.identity_verifications.
 */
export interface IdentityVerificationRecord {
  id: string;
  user_id: string;
  provider: string;
  provider_verification_id: string | null;
  status: IdentityVerificationStatus;
  verified_name?: string | null;
  country_code?: string | null;
  submitted_at: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Typed Application Errors ──────────────────────────────────────────────────

/**
 * Base error class for all identity verification errors.
 */
export class IdentityVerificationError extends Error {
  readonly code: string;

  constructor(message: string, code: string = "IDENTITY_VERIFICATION_ERROR") {
    super(message);
    this.name = "IdentityVerificationError";
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Thrown when an invalid or unauthenticated user ID is provided.
 */
export class InvalidUserError extends IdentityVerificationError {
  constructor(message: string = "A valid authenticated user ID is required.") {
    super(message, "INVALID_USER");
    this.name = "InvalidUserError";
  }
}

/**
 * Thrown when the configured identity verification provider is invalid or missing required configuration.
 */
export class ProviderConfigurationError extends IdentityVerificationError {
  constructor(message: string = "Identity verification provider configuration is invalid or missing.") {
    super(message, "PROVIDER_CONFIGURATION_ERROR");
    this.name = "ProviderConfigurationError";
  }
}

/**
 * Thrown when the verification session cannot be created with the provider.
 */
export class SessionCreationError extends IdentityVerificationError {
  constructor(message: string = "Failed to create identity verification session.") {
    super(message, "SESSION_CREATION_FAILED");
    this.name = "SessionCreationError";
  }
}

/**
 * Thrown or referenced when an active verification session is already in progress for a user.
 */
export class ExistingPendingVerificationError extends IdentityVerificationError {
  readonly existingSession?: IdentityVerificationSession;

  constructor(
    message: string = "An active verification session is already in progress.",
    existingSession?: IdentityVerificationSession
  ) {
    super(message, "EXISTING_PENDING_VERIFICATION");
    this.name = "ExistingPendingVerificationError";
    this.existingSession = existingSession;
  }
}

/**
 * Thrown when querying verification status from the provider fails.
 */
export class ProviderStatusError extends IdentityVerificationError {
  constructor(message: string = "Failed to retrieve verification status from provider.") {
    super(message, "PROVIDER_STATUS_ERROR");
    this.name = "ProviderStatusError";
  }
}
