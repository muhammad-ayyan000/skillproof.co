import crypto from "crypto";
import { NextRequest } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { PartnerAuthResult } from "./types";

export const GIVEGIGS_HEADER_NAME = "x-givegigs-api-key";

// Scoped test hook for integration testing without global process mutation
let _testAdminClient: any = null;

export function _setTestAdminClient(client: any | null): void {
  _testAdminClient = client;
}

export function _getAdminClient(injectedClient?: any): any {
  return injectedClient || _testAdminClient || createAdminSupabaseClient();
}

/**
 * Computes a standard SHA-256 hexadecimal hash from a raw API key.
 * Always produces 64 lowercase hexadecimal characters.
 */
export function hashPartnerApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

/**
 * Safely compares two hexadecimal strings using constant-time evaluation
 * to prevent timing side-channel attacks.
 */
export function timingSafeHashMatch(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Authenticates an incoming GiveGigs partner API request.
 *
 * Security Requirements:
 * - Scans exclusively for the `X-GiveGigs-API-Key` header.
 * - Enforces minimum (16 chars) and maximum (128 chars) bounds on raw key length before any hashing or DB access.
 * - Raw key is hashed immediately with SHA-256 before any database operation.
 * - Never logs or stores the raw API key.
 * - Validates:
 *   1. Hash exists in public.partner_api_keys.
 *   2. Key is not revoked (revoked_at IS NULL).
 *   3. Key is not expired (expires_at IS NULL OR expires_at > NOW()).
 * - Returns uniform non-disclosing 401 responses for all authentication failures
 *   (missing header, malformed key, unrecognized key, revoked key, expired key).
 * - Asynchronously updates `last_used_at` timestamp without blocking or failing valid requests.
 */
export async function authenticatePartnerRequest(
  request: NextRequest,
  injectedAdminClient?: any
): Promise<PartnerAuthResult> {
  const rawKey = request.headers.get(GIVEGIGS_HEADER_NAME)?.trim();

  // Consistent 401 response helper
  const unauthorizedResponse: PartnerAuthResult = {
    authenticated: false,
    statusCode: 401,
    error: "Unauthorized",
    message: "Invalid or missing API key.",
  };

  // Enforce input length boundaries: minimum 16 chars, maximum 128 chars
  // Happens BEFORE hashing and database lookup; rejects DoS / oversized headers
  if (!rawKey || typeof rawKey !== "string" || rawKey.length < 16 || rawKey.length > 128) {
    return unauthorizedResponse;
  }

  const computedHash = hashPartnerApiKey(rawKey);

  try {
    const adminClient = _getAdminClient(injectedAdminClient);

    // Query partner_api_keys table by unique key_hash
    const { data: keyRecord, error: dbError } = await adminClient
      .from("partner_api_keys")
      .select("id, partner_name, key_hash, expires_at, revoked_at, last_used_at")
      .eq("key_hash", computedHash)
      .maybeSingle();

    if (dbError) {
      console.error("[GiveGigs Auth] Database lookup error occurred.");
      return unauthorizedResponse;
    }

    if (!keyRecord) {
      return unauthorizedResponse;
    }

    // Defense-in-depth: constant-time comparison of the computed and stored hash
    if (!timingSafeHashMatch(keyRecord.key_hash, computedHash)) {
      return unauthorizedResponse;
    }

    // Check revocation status: revoked keys are immediately invalid
    if (keyRecord.revoked_at !== null) {
      return unauthorizedResponse;
    }

    // Check expiration: expired keys are immediately invalid
    if (keyRecord.expires_at !== null) {
      const expirationDate = new Date(keyRecord.expires_at);
      if (isNaN(expirationDate.getTime()) || expirationDate <= new Date()) {
        return unauthorizedResponse;
      }
    }

    // Telemetry: update last_used_at timestamp in a non-blocking background promise
    // Failure to record telemetry must never abort an otherwise authenticated request
    try {
      adminClient
        .from("partner_api_keys")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", keyRecord.id)
        .then(() => {})
        .catch((err: any) => {
          console.error("[GiveGigs Auth] Telemetry update failed:", err?.message || err);
        });
    } catch {
      // Intentionally suppressed: telemetry error must not break execution
    }

    return {
      authenticated: true,
      partnerName: keyRecord.partner_name,
      keyHash: keyRecord.key_hash,
      keyId: keyRecord.id,
    };
  } catch (err: any) {
    console.error("[GiveGigs Auth] Unexpected exception during authentication.");
    return unauthorizedResponse;
  }
}

/**
 * Server-only administrative utility to provision a new partner API key.
 *
 * Security:
 * - Generates 32 bytes of cryptographically secure random entropy (64 hex characters).
 * - Formats with partner-specific prefix: `gg_live_<64-hex>`.
 * - Computes SHA-256 digest matching database format constraint (`CHECK length = 64`).
 * - Callers must display `rawKey` exactly once to the administrator; only `keyHash` should be persisted.
 */
export function generatePartnerApiKeyMaterial(partnerName: string = "GiveGigs"): {
  rawKey: string;
  keyHash: string;
  partnerName: string;
} {
  const entropy = crypto.randomBytes(32).toString("hex");
  const rawKey = `gg_live_${entropy}`;
  const keyHash = hashPartnerApiKey(rawKey);

  return {
    rawKey,
    keyHash,
    partnerName,
  };
}
