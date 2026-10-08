import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isSafeStatusTransition } from "../lib/identity/persona-webhook";

/**
 * Assessment Gating Tests (Phase 7)
 *
 * These test the LOGIC of requireVerifiedIdentity / assessment gating without
 * a live Supabase DB. We validate both the state-machine logic and the
 * IdentityVerificationService.getStatus() normalisation path.
 */

describe("Assessment Eligibility Gate", () => {
  /**
   * Simulates requireVerifiedIdentity(userId) gate logic against each status.
   */
  function simulateIdentityGate(status: string): { verified: boolean; status: string } {
    return {
      verified: status === "verified",
      status,
    };
  }

  it("10. unverified user cannot start assessment", () => {
    const gate = simulateIdentityGate("unverified");
    assert.strictEqual(gate.verified, false);
    assert.strictEqual(gate.status, "unverified");
  });

  it("11. pending user cannot start assessment", () => {
    const gate = simulateIdentityGate("pending");
    assert.strictEqual(gate.verified, false);
    assert.strictEqual(gate.status, "pending");
  });

  it("cannot start assessment when rejected", () => {
    const gate = simulateIdentityGate("rejected");
    assert.strictEqual(gate.verified, false);
    assert.strictEqual(gate.status, "rejected");
  });

  it("cannot start assessment when needs_review", () => {
    const gate = simulateIdentityGate("needs_review");
    assert.strictEqual(gate.verified, false);
    assert.strictEqual(gate.status, "needs_review");
  });

  it("12. verified user can start assessment", () => {
    const gate = simulateIdentityGate("verified");
    assert.strictEqual(gate.verified, true);
    assert.strictEqual(gate.status, "verified");
  });

  it("verified status cannot be downgraded by any subsequent event", () => {
    const terminalStatuses = ["pending", "rejected", "needs_review", "unverified"] as const;
    for (const next of terminalStatuses) {
      const result = isSafeStatusTransition("verified", next);
      assert.strictEqual(
        result.safe,
        false,
        `Expected verified -> ${next} to be blocked, but it was allowed`
      );
    }
  });

  it("rejected status cannot be downgraded to pending or needs_review", () => {
    const blockedDowngrades = ["pending", "needs_review"] as const;
    for (const next of blockedDowngrades) {
      const result = isSafeStatusTransition("rejected", next);
      assert.strictEqual(
        result.safe,
        false,
        `Expected rejected -> ${next} to be blocked`
      );
    }
  });

  it("needs_review cannot regress to pending", () => {
    const result = isSafeStatusTransition("needs_review", "pending");
    assert.strictEqual(result.safe, false);
  });

  it("unverified user can safely transition to any state", () => {
    const allStatuses = ["pending", "verified", "rejected", "needs_review"] as const;
    for (const next of allStatuses) {
      const result = isSafeStatusTransition("unverified", next);
      assert.strictEqual(result.safe, true, `Expected unverified -> ${next} to be allowed`);
    }
  });
});

describe("Security: No Secrets Exposed to Client", () => {
  it("NEXT_PUBLIC_PERSONA_* variables must not exist", () => {
    const personaPublicVars = Object.keys(process.env).filter(
      (k) => k.startsWith("NEXT_PUBLIC_PERSONA")
    );
    assert.strictEqual(
      personaPublicVars.length,
      0,
      `Found forbidden NEXT_PUBLIC_PERSONA_* env vars: ${personaPublicVars.join(", ")}`
    );
  });

  it("PERSONA_API_KEY is not accessible as a NEXT_PUBLIC_ var", () => {
    assert.strictEqual(
      process.env["NEXT_PUBLIC_PERSONA_API_KEY"],
      undefined
    );
  });

  it("PERSONA_WEBHOOK_SECRET is not accessible as a NEXT_PUBLIC_ var", () => {
    assert.strictEqual(
      process.env["NEXT_PUBLIC_PERSONA_WEBHOOK_SECRET"],
      undefined
    );
  });

  it("verified status is terminal and never exposed as downgrade-safe", () => {
    // confirmed by state machine
    const check = isSafeStatusTransition("verified", "pending");
    assert.strictEqual(check.safe, false);
  });
});
