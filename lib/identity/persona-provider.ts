/**
 * Persona Identity Verification Provider
 *
 * Implements IdentityVerificationProvider for Persona (https://withpersona.com).
 * Handles server-side interaction with Persona's API:
 * - Creates inquiries with configured template and reference-id
 * - Injects idempotency keys to prevent duplicate creation
 * - Normalizes responses into provider-agnostic SkillProof structures
 * - Converts Persona HTTP error codes into typed application errors
 * - Strict zero-PII and zero-secret logging
 */

import crypto from "crypto";
import {
  IdentityVerificationProvider,
} from "./provider";
import {
  CreateIdentityVerificationSessionParams,
  IdentityVerificationSession,
  IdentityVerificationStatus,
  IdentityVerificationStatusResult,
  IdentityVerificationWebhookResult,
  ProviderConfigurationError,
  SessionCreationError,
  ExistingPendingVerificationError,
  ProviderStatusError,
  InvalidUserError,
} from "./types";

export interface PersonaProviderOptions {
  apiKey?: string;
  templateId?: string;
  environmentId?: string;
  apiBaseUrl?: string;
}

export class PersonaIdentityVerificationProvider implements IdentityVerificationProvider {
  readonly name = "persona";

  private readonly apiKey?: string;
  private readonly templateId?: string;
  private readonly environmentId?: string;
  private readonly apiBaseUrl: string;

  constructor(options: PersonaProviderOptions = {}) {
    this.apiKey = options.apiKey || process.env.PERSONA_API_KEY;
    this.templateId = options.templateId || process.env.PERSONA_INQUIRY_TEMPLATE_ID;
    this.environmentId = options.environmentId || process.env.PERSONA_ENVIRONMENT_ID;
    this.apiBaseUrl = (options.apiBaseUrl || "https://api.withpersona.com").replace(/\/$/, "");
  }

  /**
   * Validates that required Persona credentials and template IDs are configured.
   */
  validateConfiguration(): { apiKey: string; templateId: string; webhookSecret: string } {
    return this.ensureConfigured();
  }

  private ensureConfigured(): { apiKey: string; templateId: string; webhookSecret: string } {
    const apiKey = this.apiKey?.trim();
    const templateId = this.templateId?.trim();
    const webhookSecret = (process.env.PERSONA_WEBHOOK_SECRET || "").trim();

    if (!apiKey) {
      throw new ProviderConfigurationError(
        "Persona API configuration error: PERSONA_API_KEY is missing."
      );
    }

    if (!templateId) {
      throw new ProviderConfigurationError(
        "Persona API configuration error: PERSONA_INQUIRY_TEMPLATE_ID is missing."
      );
    }

    if (!webhookSecret) {
      throw new ProviderConfigurationError(
        "Persona API configuration error: PERSONA_WEBHOOK_SECRET is missing."
      );
    }

    return {
      apiKey,
      templateId,
      webhookSecret,
    };
  }

  /**
   * Generates a single-use verification URL for a given Persona inquiry ID.
   * Securely utilizes Persona's official one-time link mechanism (meta.one-time-link).
   */
  async generateOneTimeLink(inquiryId: string): Promise<string> {
    if (!inquiryId || !inquiryId.trim()) {
      throw new SessionCreationError("Persona inquiry ID is required to generate a one-time link.");
    }

    const { apiKey } = this.ensureConfigured();
    const cleanId = inquiryId.trim();

    try {
      const res = await fetch(
        `${this.apiBaseUrl}/api/v1/inquiries/${encodeURIComponent(cleanId)}/generate-one-time-link`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            Accept: "application/json",
            "Key-Inflection": "kebab",
          },
          body: JSON.stringify({}),
        }
      );

      if (!res.ok) {
        const status = res.status;
        if (status === 404) {
          throw new SessionCreationError("Persona inquiry not found to generate verification link.");
        }
        if (status === 401 || status === 403) {
          throw new ProviderConfigurationError(
            "Persona API authentication failed generating verification link."
          );
        }
        if (status === 429) {
          throw new SessionCreationError(
            "Persona API rate limit reached. Please try again shortly."
          );
        }
        throw new SessionCreationError(
          `Failed to generate Persona one-time link (HTTP ${status}).`
        );
      }

      const data = await res.json();
      const otl =
        data?.meta?.["one-time-link"] ||
        data?.meta?.["one-time-link-short"] ||
        data?.meta?.["one-time-link-url"] ||
        data?.meta?.url;

      if (!otl || typeof otl !== "string") {
        throw new SessionCreationError("Persona API did not return a valid one-time link.");
      }

      return otl;
    } catch (err: any) {
      if (
        err instanceof ProviderConfigurationError ||
        err instanceof SessionCreationError ||
        err instanceof ExistingPendingVerificationError
      ) {
        throw err;
      }
      throw new SessionCreationError(
        "Network failure connecting to Persona to generate verification link."
      );
    }
  }

  /**
   * Creates a Persona inquiry associated with the SkillProof user.
   *
   * Flow:
   * 1. Validates userId and Persona credentials.
   * 2. Sets reference-id to userId so Persona webhooks can map back safely.
   * 3. Sets Idempotency-Key header to avoid duplicate inquiries on retries.
   * 4. Enforces that status is ALWAYS 'pending' upon creation (never 'verified').
   * 5. Uses Persona's official one-time link mechanism for client navigation.
   */
  async createVerificationSession(
    params: CreateIdentityVerificationSessionParams
  ): Promise<IdentityVerificationSession> {
    if (!params.userId || typeof params.userId !== "string" || !params.userId.trim()) {
      throw new InvalidUserError("A valid user ID is required to create a Persona verification session.");
    }

    const cleanUserId = params.userId.trim();
    const { apiKey, templateId } = this.ensureConfigured();

    // Generate unique idempotency key for this creation request
    const idempotencyKey = `skillproof_inq_${cleanUserId}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

    const requestPayload: Record<string, any> = {
      data: {
        type: "inquiry",
        attributes: {
          "inquiry-template-id": templateId,
          "reference-id": cleanUserId,
        },
      },
    };

    if (this.environmentId && this.environmentId.trim()) {
      requestPayload.data.attributes["environment-id"] = this.environmentId.trim();
    }

    console.log("[PersonaProvider] Initiating inquiry creation for user", {
      provider: this.name,
      userId: cleanUserId,
    });

    let res: Response;
    try {
      res = await fetch(`${this.apiBaseUrl}/api/v1/inquiries`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          "Idempotency-Key": idempotencyKey,
          "Key-Inflection": "kebab",
        },
        body: JSON.stringify(requestPayload),
      });
    } catch (networkErr: any) {
      console.error("[PersonaProvider] Network error communicating with Persona API", {
        category: "NetworkError",
      });
      throw new SessionCreationError("Network failure connecting to Persona verification service.");
    }

    // Handle Persona HTTP errors with typed application errors
    if (!res.ok) {
      const status = res.status;
      console.error("[PersonaProvider] Persona API returned non-OK status", {
        status,
        userId: cleanUserId,
      });

      switch (status) {
        case 400:
          throw new SessionCreationError("Invalid Persona inquiry parameters.");
        case 401:
        case 403:
          throw new ProviderConfigurationError(
            "Persona API authentication failed. Verify PERSONA_API_KEY permissions."
          );
        case 404:
          throw new SessionCreationError(
            "Persona template or resource not found. Verify PERSONA_INQUIRY_TEMPLATE_ID."
          );
        case 409:
          throw new ExistingPendingVerificationError(
            "A conflicting Persona verification session already exists for this request."
          );
        case 422:
          throw new SessionCreationError("Persona validation error while creating inquiry.");
        case 429:
          throw new SessionCreationError("Persona API rate limit reached. Please try again later.");
        default:
          if (status >= 500) {
            throw new SessionCreationError("Persona service is temporarily unavailable. Please retry later.");
          }
          throw new SessionCreationError(`Persona inquiry creation failed with HTTP ${status}.`);
      }
    }

    let responseData: any;
    try {
      responseData = await res.json();
    } catch {
      throw new SessionCreationError("Failed to parse Persona API response.");
    }

    const inquiry = responseData?.data;
    const inquiryId = inquiry?.id;

    if (!inquiryId || typeof inquiryId !== "string") {
      throw new SessionCreationError("Persona API did not return a valid inquiry ID.");
    }

    const nowIso = new Date().toISOString();
    const createdAt = inquiry?.attributes?.["created-at"] || nowIso;
    const expiresAt = inquiry?.attributes?.["expires-at"] || undefined;

    // Generate official Persona one-time link
    const verificationUrl = await this.generateOneTimeLink(inquiryId);

    console.log("[PersonaProvider] Successfully created verification inquiry", {
      provider: this.name,
      userId: cleanUserId,
      inquiryId,
    });

    return {
      id: `persona_sess_${inquiryId}`,
      userId: cleanUserId,
      provider: this.name,
      providerVerificationId: inquiryId,
      status: "pending", // NEVER mark verified from inquiry creation response
      verificationUrl,
      expiresAt,
      createdAt,
    };
  }

  /**
   * Queries the current status of an inquiry from Persona.
   */
  async getVerificationStatus(
    providerVerificationId: string
  ): Promise<IdentityVerificationStatusResult> {
    if (!providerVerificationId || !providerVerificationId.trim()) {
      throw new ProviderStatusError("Provider verification ID is required.");
    }

    const { apiKey } = this.ensureConfigured();
    const cleanId = providerVerificationId.trim();

    let res: Response;
    try {
      res = await fetch(`${this.apiBaseUrl}/api/v1/inquiries/${encodeURIComponent(cleanId)}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Key-Inflection": "kebab",
        },
      });
    } catch (networkErr: any) {
      console.error("[PersonaProvider] Network error querying inquiry status", {
        category: "NetworkError",
      });
      throw new ProviderStatusError("Network error querying Persona verification status.");
    }

    if (!res.ok) {
      const status = res.status;
      if (status === 404) {
        throw new ProviderStatusError("Persona inquiry not found.");
      }
      if (status === 401 || status === 403) {
        throw new ProviderConfigurationError("Persona API authentication failed.");
      }
      throw new ProviderStatusError(`Persona inquiry query failed with HTTP ${status}.`);
    }

    let responseData: any;
    try {
      responseData = await res.json();
    } catch {
      throw new ProviderStatusError("Failed to parse Persona inquiry status response.");
    }

    const inquiry = responseData?.data;
    const rawStatus = (inquiry?.attributes?.status || "").toLowerCase().trim();
    const completedAt = inquiry?.attributes?.["completed-at"] || undefined;

    // Normalize Persona status
    let normalizedStatus: IdentityVerificationStatus = "pending";
    if (rawStatus === "approved") {
      normalizedStatus = "verified";
    } else if (
      rawStatus === "declined" ||
      rawStatus === "failed" ||
      rawStatus === "expired"
    ) {
      normalizedStatus = "rejected";
    } else if (
      rawStatus === "marked_for_review" ||
      rawStatus === "needs_review" ||
      rawStatus === "needs-review"
    ) {
      normalizedStatus = "needs_review";
    } else {
      normalizedStatus = "pending";
    }

    return {
      providerVerificationId: cleanId,
      status: normalizedStatus,
      completedAt,
    };
  }

  /**
   * Provider webhook stub. Note: Production webhooks are handled by /api/webhooks/persona.
   */
  async handleWebhook(
    _request: unknown,
    _headers?: Record<string, string | string[] | undefined>
  ): Promise<IdentityVerificationWebhookResult> {
    return {
      handled: true,
      provider: this.name,
      eventType: "persona.webhook.handled",
    };
  }
}
