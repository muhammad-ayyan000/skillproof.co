/**
 * Persona Webhook Processing Engine
 *
 * Secure server-side processing for Persona identity verification webhooks:
 * - Constant-time HMAC-SHA256 signature verification via Persona-Signature header
 * - Defensive JSON:API payload parsing
 * - Event normalization to SkillProof domain statuses
 * - User reference validation and safe matching
 * - Idempotency checking via identity_webhook_events
 * - Monotonic and safe state transitions (preventing status regression)
 * - Strict PII / secret non-logging guarantees
 */

import crypto from "crypto";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { IdentityVerificationStatus } from "./types";

/**
 * Supported Persona inquiry event names.
 */
export const SUPPORTED_PERSONA_EVENTS = [
  "inquiry.created",
  "inquiry.started",
  "inquiry.completed",
  "inquiry.approved",
  "inquiry.declined",
  "inquiry.failed",
  "inquiry.marked-for-review",
  "inquiry.expired",
] as const;

export type SupportedPersonaEvent = (typeof SUPPORTED_PERSONA_EVENTS)[number];

/**
 * Mapping from Persona inquiry event types to SkillProof normalized identity statuses.
 * Note: inquiry.completed maps to 'pending', NOT 'verified'. Only inquiry.approved yields 'verified'.
 */
export const PERSONA_EVENT_TO_NORMALIZED_STATUS: Record<
  SupportedPersonaEvent,
  IdentityVerificationStatus
> = {
  "inquiry.created": "pending",
  "inquiry.started": "pending",
  "inquiry.completed": "pending",
  "inquiry.approved": "verified",
  "inquiry.declined": "rejected",
  "inquiry.failed": "rejected",
  "inquiry.marked-for-review": "needs_review",
  "inquiry.expired": "rejected",
};

/**
 * Flag indicating whether identity verification is currently suspended / Coming Soon.
 * While true, no incoming webhook is allowed to grant 'verified' status.
 */
export const IS_IDENTITY_VERIFICATION_SUSPENDED = true;

/**
 * Validates whether the server environment is authoritatively configured
 * for genuine production Persona identity verification.
 * 
 * Rules:
 * - Must NOT be in suspended / Coming Soon mode.
 * - NODE_ENV must be "production".
 * - PERSONA_API_KEY must begin with "persona_production_".
 * - If sandbox or non-production, returns false (fail closed).
 */
export function isAuthoritativeProductionPersonaConfigured(): boolean {
  if (IS_IDENTITY_VERIFICATION_SUSPENDED) {
    return false;
  }

  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    return false;
  }

  const apiKey = (process.env.PERSONA_API_KEY || "").trim();
  if (!apiKey.startsWith("persona_production_")) {
    return false;
  }

  const envId = (process.env.PERSONA_ENVIRONMENT_ID || "").trim();
  if (envId.toLowerCase().includes("sandbox")) {
    return false;
  }

  return true;
}

/**
 * Result of Persona webhook signature validation.
 */
export interface PersonaSignatureVerificationResult {
  valid: boolean;
  reason?: "missing_signature" | "missing_secret" | "malformed_signature" | "invalid_signature";
}

/**
 * Normalized extracted event details from a Persona webhook payload.
 */
export interface ExtractedPersonaEvent {
  eventId: string;
  eventName: string;
  inquiryId?: string;
  inquiryStatus?: string;
  referenceId?: string;
  eventCreatedAt?: string;
}

/**
 * Result of processing an inbound Persona webhook.
 */
export interface ProcessPersonaWebhookResult {
  success: boolean;
  duplicate?: boolean;
  ignored?: boolean;
  reason?: string;
  eventId?: string;
  eventName?: string;
  inquiryId?: string;
  userId?: string;
  status?: IdentityVerificationStatus;
}

/**
 * In-memory LRU-style cache for recent processed event IDs to provide secondary
 * idempotency protection even under transient database connectivity fluctuations.
 */
const IN_MEMORY_PROCESSED_EVENTS = new Set<string>();
const MAX_IN_MEMORY_EVENTS = 2000;

function recordInMemoryEvent(eventId: string) {
  if (IN_MEMORY_PROCESSED_EVENTS.size >= MAX_IN_MEMORY_EVENTS) {
    const firstItem = IN_MEMORY_PROCESSED_EVENTS.values().next().value;
    if (firstItem) {
      IN_MEMORY_PROCESSED_EVENTS.delete(firstItem);
    }
  }
  IN_MEMORY_PROCESSED_EVENTS.add(eventId);
}

/**
 * Resolves a server-side Supabase client for webhook processing.
 */
function getWebhookDbClient(overrideClient?: any): any {
  if (overrideClient) {
    return overrideClient;
  }
  try {
    return createAdminSupabaseClient();
  } catch {
    try {
      return createServerSupabaseClient();
    } catch {
      return null;
    }
  }
}

/**
 * Verifies the authenticity of an incoming Persona webhook request using HMAC-SHA256.
 *
 * Requirements:
 * - Read Persona-Signature header (contains t=...,v1=... pairs)
 * - Construct payload: `${t}.${rawBody}`
 * - Compute HMAC-SHA256 using PERSONA_WEBHOOK_SECRET
 * - Compare using timingSafeEqual to guard against timing attacks
 * - Supports space-separated pairs during secret rotation
 *
 * @param rawBody The unparsed, exact raw request body text.
 * @param signatureHeader The value of the Persona-Signature HTTP header.
 * @param secret The webhook secret from PERSONA_WEBHOOK_SECRET.
 */
export function verifyPersonaSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string | undefined
): PersonaSignatureVerificationResult {
  if (!signatureHeader || !signatureHeader.trim()) {
    return { valid: false, reason: "missing_signature" };
  }

  if (!secret || !secret.trim()) {
    return { valid: false, reason: "missing_secret" };
  }

  // Persona header format: "t=1493038521,v1=5257a869e7..." or space-separated sets during rotation
  const normalizedHeader = signatureHeader.replace(/,\s+/g, ",").trim();
  const signatureBlocks = normalizedHeader.split(/\s+/);

  let candidateCount = 0;

  for (const block of signatureBlocks) {
    const parts = block.split(",");
    let timestamp: string | undefined;
    let signatureHex: string | undefined;

    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith("t=")) {
        timestamp = trimmed.slice(2);
      } else if (trimmed.startsWith("v1=")) {
        signatureHex = trimmed.slice(3);
      }
    }

    if (!timestamp || !signatureHex) {
      continue;
    }

    candidateCount++;

    try {
      const expectedHex = crypto
        .createHmac("sha256", secret.trim())
        .update(`${timestamp}.${rawBody}`)
        .digest("hex");

      const expectedBuffer = Buffer.from(expectedHex, "utf-8");
      const actualBuffer = Buffer.from(signatureHex.toLowerCase(), "utf-8");

      if (
        expectedBuffer.length === actualBuffer.length &&
        crypto.timingSafeEqual(expectedBuffer, actualBuffer)
      ) {
        return { valid: true };
      }
    } catch {
      // In case of any encoding anomalies, continue to next candidate
      continue;
    }
  }

  if (candidateCount === 0) {
    return { valid: false, reason: "malformed_signature" };
  }

  return { valid: false, reason: "invalid_signature" };
}

/**
 * Validates whether a given reference identifier conforms to a valid SkillProof user identifier.
 * Accepts standard UUIDs and alphanumeric identifiers, rejecting invalid or potentially unsafe inputs.
 */
export function isValidSkillProofUserId(id: unknown): id is string {
  if (typeof id !== "string") return false;
  const trimmed = id.trim();
  if (trimmed.length < 1 || trimmed.length > 128) return false;
  // Match UUIDs or alphanumeric identifiers with hyphens/underscores
  return /^[a-zA-Z0-9_-]+$/.test(trimmed);
}

/**
 * Parses and extracts event data from a verified Persona webhook payload.
 * Defensively handles JSON:API structures and varying field name casings (kebab-case, camelCase, snake_case).
 */
export function parsePersonaWebhookPayload(rawBody: string): {
  success: boolean;
  event?: ExtractedPersonaEvent;
  error?: "invalid_json" | "malformed_payload";
} {
  let parsed: any;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { success: false, error: "invalid_json" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { success: false, error: "malformed_payload" };
  }

  const data = parsed.data;
  if (!data || typeof data !== "object") {
    return { success: false, error: "malformed_payload" };
  }

  const eventId = data.id;
  const attributes = data.attributes;
  const eventName = attributes?.name;

  if (!eventId || typeof eventId !== "string" || !eventName || typeof eventName !== "string") {
    return { success: false, error: "malformed_payload" };
  }

  const eventCreatedAt =
    attributes["created-at"] ||
    attributes.created_at ||
    attributes.createdAt ||
    undefined;

  // Inquiry resource extraction
  const payloadData = attributes.payload?.data || attributes.payload;
  let inquiryId: string | undefined;
  let inquiryStatus: string | undefined;
  let referenceId: string | undefined;

  if (payloadData && typeof payloadData === "object") {
    inquiryId = typeof payloadData.id === "string" ? payloadData.id : undefined;

    const inquiryAttrs = payloadData.attributes;
    if (inquiryAttrs && typeof inquiryAttrs === "object") {
      inquiryStatus =
        typeof inquiryAttrs.status === "string" ? inquiryAttrs.status : undefined;

      const rawRef =
        inquiryAttrs["reference-id"] ||
        inquiryAttrs.reference_id ||
        inquiryAttrs.referenceId ||
        inquiryAttrs.reference;

      if (typeof rawRef === "string") {
        referenceId = rawRef.trim();
      }
    }
  }

  return {
    success: true,
    event: {
      eventId: eventId.trim(),
      eventName: eventName.trim(),
      inquiryId,
      inquiryStatus,
      referenceId,
      eventCreatedAt: typeof eventCreatedAt === "string" ? eventCreatedAt : undefined,
    },
  };
}

/**
 * Validates whether a state transition from `currentStatus` to `nextStatus` is monotonic and safe.
 *
 * Rules:
 * - 'verified' is terminal and authoritative. It must NEVER be downgraded to 'pending', 'needs_review', or 'rejected'.
 * - 'needs_review' must not be downgraded to 'pending' by delayed 'inquiry.created' / 'inquiry.started' events.
 * - 'rejected' must not be downgraded to 'pending' or 'needs_review'.
 * - If event timestamp is demonstrably older than existing updated_at, prioritize current authoritative status.
 */
export function isSafeStatusTransition(
  currentStatus: IdentityVerificationStatus | null | undefined,
  nextStatus: IdentityVerificationStatus,
  eventCreatedAt?: string,
  recordUpdatedAt?: string
): { safe: boolean; reason?: string } {
  // If record has no previous status or unverified, all transitions are safe
  if (!currentStatus || currentStatus === "unverified") {
    return { safe: true };
  }

  // Same status is always safe (idempotent)
  if (currentStatus === nextStatus) {
    return { safe: true };
  }

  // 'verified' must never be downgraded
  if (currentStatus === "verified") {
    return {
      safe: false,
      reason: `Cannot transition from terminal verified status to ${nextStatus}`,
    };
  }

  // Timestamp sanity check: older out-of-order event arriving after a newer update
  if (eventCreatedAt && recordUpdatedAt) {
    const eventTime = new Date(eventCreatedAt).getTime();
    const recordTime = new Date(recordUpdatedAt).getTime();
    if (!isNaN(eventTime) && !isNaN(recordTime) && eventTime < recordTime - 2000) {
      // Event is older than current record state by more than 2 seconds
      // Allow only authoritative verified status to override if not already verified
      if (nextStatus !== "verified") {
        return {
          safe: false,
          reason: `Event timestamp (${eventCreatedAt}) is older than current record update (${recordUpdatedAt})`,
        };
      }
    }
  }

  // 'needs_review' cannot be downgraded back to 'pending'
  if (currentStatus === "needs_review" && nextStatus === "pending") {
    return {
      safe: false,
      reason: "Cannot downgrade needs_review status to pending",
    };
  }

  // 'rejected' cannot be downgraded to 'pending' or 'needs_review'
  if (currentStatus === "rejected" && (nextStatus === "pending" || nextStatus === "needs_review")) {
    return {
      safe: false,
      reason: `Cannot downgrade rejected status to ${nextStatus}`,
    };
  }

  return { safe: true };
}

/**
 * Core event processing engine for authenticated Persona webhook events.
 *
 * Orchestrates:
 * 1. Safe diagnostic logging
 * 2. Idempotency verification via identity_webhook_events
 * 3. Event support validation
 * 4. User reference validation
 * 5. Monotonic database state transition on public.identity_verifications
 * 6. Webhook event persistence for idempotency tracking
 */
export async function processPersonaWebhookEvent(
  event: ExtractedPersonaEvent,
  dbClientOverride?: any
): Promise<ProcessPersonaWebhookResult> {
  const { eventId, eventName, inquiryId, referenceId, eventCreatedAt } = event;
  const supabase = getWebhookDbClient(dbClientOverride);

  // 1. Safe logging
  console.log(`[Persona Webhook] Received event: ${eventName}`);

  // 2. Idempotency Check (in-memory + database)
  if (IN_MEMORY_PROCESSED_EVENTS.has(eventId)) {
    console.log(`[Persona Webhook] Successfully processed event: ${eventId} (duplicate memory hit)`);
    return {
      success: true,
      duplicate: true,
      eventId,
      eventName,
    };
  }

  if (supabase) {
    try {
      const { data: existingEventRecord } = await supabase
        .from("identity_webhook_events")
        .select("id, event_id")
        .eq("event_id", eventId)
        .maybeSingle();

      if (existingEventRecord) {
        recordInMemoryEvent(eventId);
        console.log(`[Persona Webhook] Successfully processed event: ${eventId} (duplicate database hit)`);
        return {
          success: true,
          duplicate: true,
          eventId,
          eventName,
        };
      }
    } catch {
      // Non-fatal if table check has a temporary warning
    }
  }

  // 3. Supported Events Check
  const isSupported = (SUPPORTED_PERSONA_EVENTS as readonly string[]).includes(eventName);
  if (!isSupported) {
    console.log(`[Persona Webhook] Ignoring unsupported event: ${eventName}`);

    // Persist as ignored to maintain idempotency
    if (supabase) {
      try {
        await supabase.from("identity_webhook_events").insert({
          event_id: eventId,
          provider: "persona",
          event_name: eventName,
          inquiry_id: inquiryId || null,
          user_id: referenceId || null,
          status: "ignored",
        });
      } catch {
        // Ignored
      }
    }
    recordInMemoryEvent(eventId);

    return {
      success: true,
      ignored: true,
      eventId,
      eventName,
      reason: `Unsupported event: ${eventName}`,
    };
  }

  const normalizedStatus = PERSONA_EVENT_TO_NORMALIZED_STATUS[eventName as SupportedPersonaEvent];

  // 3b. Security Gate: Fail closed for verified status
  // A Sandbox/mock approval or an approval arriving while Coming Soon must NEVER grant verified status.
  if (normalizedStatus === "verified" && !isAuthoritativeProductionPersonaConfigured()) {
    console.warn(
      `[Persona Webhook] Event ${eventId} (${eventName}) cannot grant 'verified' status: identity verification is suspended or environment is not verified production Persona.`
    );

    // Safely record event in identity_webhook_events for audit logging & idempotency
    if (supabase) {
      try {
        await supabase.from("identity_webhook_events").insert({
          event_id: eventId,
          provider: "persona",
          event_name: eventName,
          inquiry_id: inquiryId || null,
          user_id: referenceId || null,
          status: "suspended_or_sandbox_approval",
          created_at: new Date().toISOString(),
        });
      } catch {
        // Non-fatal if duplicate
      }
    }

    recordInMemoryEvent(eventId);

    return {
      success: true,
      eventId,
      eventName,
      status: "pending", // User identity record is NOT upgraded to verified
    };
  }

  // 4. Validate SkillProof User Reference
  if (!referenceId || !isValidSkillProofUserId(referenceId)) {
    console.log(
      `[Persona Webhook] Event ${eventId} (${eventName}) has no valid SkillProof reference-id. Skipping user identity update.`
    );

    if (supabase) {
      try {
        await supabase.from("identity_webhook_events").insert({
          event_id: eventId,
          provider: "persona",
          event_name: eventName,
          inquiry_id: inquiryId || null,
          user_id: null,
          status: "unreferenced",
        });
      } catch {
        // Ignored
      }
    }
    recordInMemoryEvent(eventId);

    return {
      success: true,
      ignored: true,
      eventId,
      eventName,
      reason: "No valid SkillProof user reference ID present",
    };
  }

  // 5. Query existing verification record
  let existingRecord: any = null;
  if (supabase) {
    try {
      const { data: recordData } = await supabase
        .from("identity_verifications")
        .select("id, user_id, provider, provider_verification_id, status, submitted_at, verified_at, updated_at")
        .eq("user_id", referenceId)
        .maybeSingle();

      existingRecord = recordData;
    } catch {
      // Non-fatal if select fails
    }

    // If not found by user_id but inquiryId is present, try fallback match by provider_verification_id
    if (!existingRecord && inquiryId) {
      try {
        const { data: recordByInquiry } = await supabase
          .from("identity_verifications")
          .select("id, user_id, provider, provider_verification_id, status, submitted_at, verified_at, updated_at")
          .eq("provider_verification_id", inquiryId)
          .maybeSingle();

        if (recordByInquiry) {
          existingRecord = recordByInquiry;
        }
      } catch {
        // Non-fatal
      }
    }
  }

  // 6. State Safety / Monotonic Transition Check
  const transitionCheck = isSafeStatusTransition(
    existingRecord?.status as IdentityVerificationStatus | undefined,
    normalizedStatus,
    eventCreatedAt,
    existingRecord?.updated_at
  );

  const nowIso = new Date().toISOString();

  if (!transitionCheck.safe) {
    console.log(
      `[Persona Webhook] State transition skipped for user ${referenceId}: ${transitionCheck.reason}`
    );
  } else if (supabase) {
    // 7. Update or Upsert identity_verifications
    const updatePayload: Record<string, any> = {
      provider: "persona",
      status: normalizedStatus,
      updated_at: nowIso,
    };

    if (inquiryId) {
      updatePayload.provider_verification_id = inquiryId;
    }

    // Set submitted_at when appropriate
    if (!existingRecord?.submitted_at) {
      updatePayload.submitted_at = eventCreatedAt || nowIso;
    }

    // Set verified_at ONLY when status becomes verified
    if (normalizedStatus === "verified") {
      updatePayload.verified_at = existingRecord?.verified_at || eventCreatedAt || nowIso;
    }

    try {
      if (existingRecord) {
        await supabase
          .from("identity_verifications")
          .update(updatePayload)
          .eq("id", existingRecord.id);
      } else {
        await supabase.from("identity_verifications").upsert(
          {
            user_id: referenceId,
            ...updatePayload,
            created_at: nowIso,
          },
          { onConflict: "user_id" }
        );
      }
    } catch (dbError: any) {
      // If foreign key constraint fails (user ID doesn't exist in auth.users)
      if (dbError?.code === "23503") {
        console.warn(
          `[Persona Webhook] Reference ID ${referenceId} is not a registered user, skipping user table update.`
        );
      } else {
        console.error(
          `[Persona Webhook] Database update error for event ${eventId}: ${dbError?.message || "Unknown error"}`
        );
        throw dbError;
      }
    }
  }

  // 8. Persist processed event in identity_webhook_events
  if (supabase) {
    try {
      await supabase.from("identity_webhook_events").insert({
        event_id: eventId,
        provider: "persona",
        event_name: eventName,
        inquiry_id: inquiryId || null,
        user_id: referenceId,
        status: normalizedStatus,
        created_at: nowIso,
      });
    } catch {
      // If already inserted concurrently, non-fatal
    }
  }

  recordInMemoryEvent(eventId);

  console.log(`[Persona Webhook] Successfully processed event: ${eventId}`);

  return {
    success: true,
    eventId,
    eventName,
    inquiryId,
    userId: referenceId,
    status: normalizedStatus,
  };
}
