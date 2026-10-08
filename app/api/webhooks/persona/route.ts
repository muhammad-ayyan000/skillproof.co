/**
 * Persona Webhook Route Handler
 *
 * Endpoint: POST /api/webhooks/persona
 *
 * Implements Requirement 4 — Persona Webhook Endpoint:
 * - Server-only route handler accepting POST requests only.
 * - Enforces HMAC-SHA256 signature verification over raw unparsed request text.
 * - Extracts JSON:API payload parameters safely.
 * - Maps Persona inquiry events to SkillProof normalized identity states.
 * - Enforces monotonic state transitions and idempotency protections.
 * - Complies with zero PII/secret logging standards.
 */

import { NextRequest, NextResponse } from "next/server";
import {
  verifyPersonaSignature,
  parsePersonaWebhookPayload,
  processPersonaWebhookEvent,
} from "@/lib/identity/persona-webhook";

// Explicitly handle unsupported HTTP methods with 405 Method Not Allowed
export async function GET() {
  return new NextResponse("Method Not Allowed", {
    status: 405,
    headers: { Allow: "POST" },
  });
}

export async function PUT() {
  return new NextResponse("Method Not Allowed", {
    status: 405,
    headers: { Allow: "POST" },
  });
}

export async function PATCH() {
  return new NextResponse("Method Not Allowed", {
    status: 405,
    headers: { Allow: "POST" },
  });
}

export async function DELETE() {
  return new NextResponse("Method Not Allowed", {
    status: 405,
    headers: { Allow: "POST" },
  });
}

/**
 * Handles incoming Persona webhook POST notifications.
 */
export async function POST(request: NextRequest) {
  // 1. Read request body as raw text BEFORE parsing JSON
  // Crucial: The exact raw body is required for HMAC signature verification.
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Failed to read request body" },
      { status: 400 }
    );
  }

  // 2. Read Persona-Signature and PERSONA_WEBHOOK_SECRET
  const signatureHeader =
    request.headers.get("persona-signature") ||
    request.headers.get("Persona-Signature");

  const webhookSecret = process.env.PERSONA_WEBHOOK_SECRET;

  // 3. Verify Persona Signature (timing-safe HMAC comparison)
  const verificationResult = verifyPersonaSignature(
    rawBody,
    signatureHeader,
    webhookSecret
  );

  if (!verificationResult.valid) {
    // 401 for authentication and signature failures
    return NextResponse.json(
      {
        error: "Unauthorized",
        reason: verificationResult.reason || "invalid_signature",
      },
      { status: 401 }
    );
  }

  // 4. Parse verified payload (defensively)
  const parseResult = parsePersonaWebhookPayload(rawBody);

  if (!parseResult.success || !parseResult.event) {
    return NextResponse.json(
      {
        error:
          parseResult.error === "invalid_json"
            ? "Invalid JSON payload"
            : "Malformed webhook payload",
      },
      { status: 400 }
    );
  }

  // 5. Process event safely (idempotent, monotonic, zero PII logging)
  try {
    const result = await processPersonaWebhookEvent(parseResult.event);

    return NextResponse.json(
      {
        received: true,
        eventId: result.eventId,
        duplicate: result.duplicate || false,
        ignored: result.ignored || false,
        status: result.status,
      },
      { status: 200 }
    );
  } catch (err: any) {
    // Only return 500 for genuine server/database failures
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
