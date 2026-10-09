/**
 * Server-Side Identity Verification Service
 *
 * Orchestrates identity verification workflows:
 * - Validates authenticated user sessions and parameters
 * - Enforces idempotency and duplicate pending session protection
 * - Delegates provider operations to the configured IdentityVerificationProvider
 * - Normalizes responses into SkillProof domain structures
 * - Persists normalized state in public.identity_verifications
 * - Strictly avoids leaking secrets or sensitive PII to client layers
 */

import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";
import {
  IdentityVerificationProvider,
  getIdentityVerificationProvider,
} from "./provider";
import {
  CreateIdentityVerificationSessionParams,
  IdentityVerificationRecord,
  IdentityVerificationSession,
  IdentityVerificationStatus,
  IdentityVerificationStatusResult,
  IdentityVerificationWebhookResult,
  InvalidUserError,
  SessionCreationError,
  ProviderStatusError,
} from "./types";

export interface CreateSessionOptions {
  countryCode?: string;
  returnUrl?: string;
}

export class IdentityVerificationService {
  private readonly provider: IdentityVerificationProvider;
  private readonly dbClientOverride?: any;

  constructor(provider?: IdentityVerificationProvider, dbClientOverride?: any) {
    this.provider = provider ?? getIdentityVerificationProvider();
    this.dbClientOverride = dbClientOverride;
  }

  /**
   * Returns the name of the active verification provider.
   */
  get providerName(): string {
    return this.provider.name;
  }

  /**
   * Resolves the appropriate server-side Supabase client.
   */
  private getDbClient(): any {
    if (this.dbClientOverride) {
      return this.dbClientOverride;
    }
    try {
      return createAdminSupabaseClient();
    } catch {
      return createServerSupabaseClient();
    }
  }

  /**
   * Initiates or retrieves an existing active identity verification session for an authenticated user.
   *
   * Idempotency guarantee:
   * If the user already has an active pending verification with a valid providerVerificationId,
   * the existing pending session is returned instead of creating a duplicate.
   *
   * @param userId The authenticated user ID.
   * @param options Optional country code and return URL.
   */
  async createSession(
    userId: string,
    options: CreateSessionOptions = {}
  ): Promise<IdentityVerificationSession> {
    // 1. Validate userId
    if (!userId || typeof userId !== "string" || userId.trim() === "") {
      throw new InvalidUserError("A valid authenticated user ID is required to create a verification session.");
    }

    const cleanUserId = userId.trim();
    const supabase = this.getDbClient();

    // 2. Load existing identity_verifications record if present
    let existingRecord: IdentityVerificationRecord | null = null;
    try {
      const { data, error } = await supabase
        .from("identity_verifications")
        .select("id, user_id, provider, provider_verification_id, status, verified_name, country_code, submitted_at, verified_at, rejection_reason, created_at, updated_at")
        .eq("user_id", cleanUserId)
        .maybeSingle();

      if (!error && data) {
        existingRecord = data as IdentityVerificationRecord;
      }
    } catch {
      // Non-fatal if table query fails; proceed to provider
    }

    // 3. Idempotency Check: prevent duplicate active sessions
    if (
      existingRecord &&
      existingRecord.status === "pending" &&
      existingRecord.provider_verification_id
    ) {
      console.log("[IdentityVerificationService] Reusing existing pending session", {
        provider: existingRecord.provider,
        userId: cleanUserId,
        recordId: existingRecord.id,
      });

      let verificationUrl: string | undefined;
      if (typeof (this.provider as any).generateOneTimeLink === "function") {
        try {
          verificationUrl = await (this.provider as any).generateOneTimeLink(
            existingRecord.provider_verification_id
          );
        } catch (linkErr) {
          console.warn("[IdentityVerificationService] Could not generate one-time link for existing inquiry, using hosted inquiry URL", {
            userId: cleanUserId,
          });
          if (existingRecord.provider === "persona" || this.provider.name === "persona") {
            verificationUrl = `https://withpersona.com/verify?inquiry-id=${encodeURIComponent(existingRecord.provider_verification_id)}`;
          }
        }
      } else if (existingRecord.provider === "mock" && this.provider.name === "mock") {
        verificationUrl = `https://verify.skillproof.internal/mock-session?providerVerificationId=${encodeURIComponent(existingRecord.provider_verification_id)}`;
      }

      if (verificationUrl) {
        return {
          id: existingRecord.id,
          userId: existingRecord.user_id,
          provider: existingRecord.provider || this.provider.name,
          providerVerificationId: existingRecord.provider_verification_id,
          status: "pending",
          verificationUrl,
          createdAt: existingRecord.created_at || existingRecord.submitted_at || new Date().toISOString(),
        };
      }
    }

    // 4. Request session from configured provider
    const providerParams: CreateIdentityVerificationSessionParams = {
      userId: cleanUserId,
      countryCode: options.countryCode,
      returnUrl: options.returnUrl,
    };

    let session: IdentityVerificationSession;
    try {
      session = await this.provider.createVerificationSession(providerParams);
    } catch (err: any) {
      console.error("[IdentityVerificationService] Provider session creation failed", {
        provider: this.provider.name,
        userId: cleanUserId,
        errorCategory: err?.name || "UnknownError",
      });
      throw new SessionCreationError(
        `Failed to create verification session with provider: ${err?.message || "Unknown error"}`
      );
    }

    // 5. Persist normalized state into public.identity_verifications
    const now = new Date().toISOString();
    try {
      const { data: savedRecord, error: dbError } = await supabase
        .from("identity_verifications")
        .upsert(
          {
            user_id: cleanUserId,
            provider: session.provider,
            provider_verification_id: session.providerVerificationId,
            status: "pending",
            submitted_at: now,
            updated_at: now,
          },
          { onConflict: "user_id" }
        )
        .select("id, user_id, provider, provider_verification_id, status, created_at, updated_at")
        .single();

      if (!dbError && savedRecord?.id) {
        session.id = savedRecord.id;
      }

      console.log("[IdentityVerificationService] Verification session created and recorded", {
        provider: session.provider,
        userId: cleanUserId,
        recordId: savedRecord?.id || session.id,
      });
    } catch (dbErr) {
      console.error("[IdentityVerificationService] DB persistence warning", {
        userId: cleanUserId,
        errorCategory: "DatabaseUpsertWarning",
      });
    }

    return session;
  }

  /**
   * Retrieves the current normalized verification status for a user.
   *
   * @param userId The authenticated user ID.
   */
  async getStatus(userId: string): Promise<IdentityVerificationStatusResult> {
    // 1. Validate userId
    if (!userId || typeof userId !== "string" || userId.trim() === "") {
      throw new InvalidUserError("A valid authenticated user ID is required to query verification status.");
    }

    const cleanUserId = userId.trim();
    const supabase = this.getDbClient();

    // 2. Fetch normalized record from public.identity_verifications
    const { data: record, error: dbError } = await supabase
      .from("identity_verifications")
      .select("id, user_id, provider, provider_verification_id, status, verified_name, country_code, submitted_at, verified_at, rejection_reason, created_at, updated_at")
      .eq("user_id", cleanUserId)
      .maybeSingle();

    if (dbError || !record) {
      return {
        providerVerificationId: "",
        status: "unverified",
      };
    }

    const typedRecord = record as IdentityVerificationRecord;

    // 3. If session is pending and has a provider verification ID, poll provider status if applicable
    if (typedRecord.status === "pending" && typedRecord.provider_verification_id) {
      try {
        const providerStatus = await this.provider.getVerificationStatus(
          typedRecord.provider_verification_id
        );

        // If provider status transitioned to verified, rejected, or needs_review
        if (providerStatus.status !== typedRecord.status) {
          const now = new Date().toISOString();
          const updatePayload: Record<string, any> = {
            status: providerStatus.status,
            updated_at: now,
          };

          if (providerStatus.status === "verified") {
            updatePayload.verified_at = providerStatus.completedAt || now;
            if (providerStatus.verifiedName) {
              updatePayload.verified_name = providerStatus.verifiedName;
            }
            if (providerStatus.countryCode) {
              updatePayload.country_code = providerStatus.countryCode;
            }
          } else if (providerStatus.status === "rejected") {
            if (providerStatus.rejectionReason) {
              updatePayload.rejection_reason = providerStatus.rejectionReason;
            }
          }

          await supabase
            .from("identity_verifications")
            .update(updatePayload)
            .eq("user_id", cleanUserId);
        }

        return providerStatus;
      } catch (providerErr: any) {
        console.error("[IdentityVerificationService] Status check provider warning", {
          provider: this.provider.name,
          userId: cleanUserId,
          errorCategory: providerErr?.name || "ProviderStatusError",
        });
        throw new ProviderStatusError("Could not retrieve verification status from provider.");
      }
    }

    // 4. Return normalized status from database record
    return {
      providerVerificationId: typedRecord.provider_verification_id || "",
      status: typedRecord.status as IdentityVerificationStatus,
      verifiedName: typedRecord.verified_name || undefined,
      countryCode: typedRecord.country_code || undefined,
      completedAt: typedRecord.verified_at || undefined,
      rejectionReason: typedRecord.rejection_reason || undefined,
    };
  }

  /**
   * Processes an inbound webhook payload via the provider interface.
   * Server-only execution.
   */
  async handleWebhook(
    payload: unknown,
    headers?: Record<string, string | string[] | undefined>
  ): Promise<IdentityVerificationWebhookResult> {
    return this.provider.handleWebhook(payload, headers);
  }
}

/**
 * Server-side singleton instance of IdentityVerificationService.
 */
export const identityVerificationService = new IdentityVerificationService();

/**
 * Server-side helper to verify that a user has achieved 'verified' identity status.
 * Used across the system for gating protected assessments and sensitive actions.
 */
export async function requireVerifiedIdentity(userId: string): Promise<{
  verified: boolean;
  status: IdentityVerificationStatus;
}> {
  if (!userId || typeof userId !== "string" || !userId.trim()) {
    return { verified: false, status: "unverified" };
  }
  const result = await identityVerificationService.getStatus(userId.trim());
  return {
    verified: result.status === "verified",
    status: result.status,
  };
}
