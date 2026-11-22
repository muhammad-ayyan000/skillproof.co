"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { identityVerificationService } from "@/lib/identity/service";
import { IdentityVerificationStatus } from "@/lib/identity/types";

export interface StartVerificationResult {
  success?: boolean;
  error?: string | null;
  session?: {
    id: string;
    provider: string;
    providerVerificationId: string;
    status: IdentityVerificationStatus;
    verificationUrl?: string;
    expiresAt?: string;
    createdAt: string;
  };
}

export interface GetIdentityStatusResult {
  success?: boolean;
  error?: string | null;
  status: IdentityVerificationStatus;
  provider?: string;
  providerVerificationId?: string;
  verifiedName?: string;
  countryCode?: string;
  completedAt?: string;
  rejectionReason?: string;
}

const IDENTITY_VERIFICATION_COMING_SOON = true;

/**
 * Server action to initiate an identity verification session for the authenticated user.
 * Strictly server-side: Persona API keys and credentials are never exposed to the client.
 */
export async function startIdentityVerification(options?: {
  countryCode?: string;
  returnUrl?: string;
}): Promise<StartVerificationResult> {
  // Server-enforced feature gate: Identity verification is Coming Soon / suspended
  if (IDENTITY_VERIFICATION_COMING_SOON) {
    return {
      success: false,
      error: "Identity verification is coming soon.",
    };
  }

  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase server client unavailable." };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "You must be signed in to verify identity." };
  }

  try {
    const session = await identityVerificationService.createSession(user.id, {
      countryCode: options?.countryCode,
      returnUrl: options?.returnUrl,
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/profile");

    return {
      success: true,
      error: null,
      session: {
        id: session.id,
        provider: session.provider,
        providerVerificationId: session.providerVerificationId,
        status: session.status,
        verificationUrl: session.verificationUrl,
        expiresAt: session.expiresAt,
        createdAt: session.createdAt,
      },
    };
  } catch (err: any) {
    console.error("[IdentityAction] startIdentityVerification error", {
      code: err?.code || "UNKNOWN",
      name: err?.name || "Error",
    });

    return {
      success: false,
      error:
        err?.message ||
        "Failed to initiate identity verification. Please try again later.",
    };
  }
}

/**
 * Server action to retrieve the current normalized identity verification status.
 */
export async function getIdentityVerificationStatus(): Promise<GetIdentityStatusResult> {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase server client unavailable.", status: "unverified" };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Not authenticated.", status: "unverified" };
  }

  try {
    const statusResult = await identityVerificationService.getStatus(user.id);

    return {
      success: true,
      error: null,
      status: statusResult.status,
      providerVerificationId: statusResult.providerVerificationId,
      verifiedName: statusResult.verifiedName,
      countryCode: statusResult.countryCode,
      completedAt: statusResult.completedAt,
      rejectionReason: statusResult.rejectionReason,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to retrieve verification status.",
      status: "unverified",
    };
  }
}
