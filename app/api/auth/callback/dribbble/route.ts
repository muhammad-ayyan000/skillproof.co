import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { exchangeDribbbleOAuthCode, fetchDribbbleUser } from "@/lib/services/dribbble";
import { encryptToken } from "@/lib/security/encryption";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/callback/dribbble
 *
 * Handles Dribbble OAuth callback: validates state, exchanges authorization code for access token,
 * checks for duplicate account linkage, encrypts credentials, and saves the connected account.
 */
export async function GET(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const searchParams = request.nextUrl.searchParams;

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  // Read security cookies
  const cookieState = request.cookies.get("sp_dribbble_state")?.value;
  const cookieUid = request.cookies.get("sp_dribbble_uid")?.value;

  // Helper: clean redirect that always purges security cookies
  const createCleanRedirect = (path: string) => {
    const res = NextResponse.redirect(`${origin}${path}`);
    res.cookies.delete("sp_dribbble_state");
    res.cookies.delete("sp_dribbble_uid");
    return res;
  };

  // STEP 1 — Provider returned error
  if (error) {
    const message =
      error === "access_denied"
        ? "Dribbble authorization was declined."
        : errorDescription || error;
    console.log("[Dribbble Callback] Provider error:", error);
    return createCleanRedirect(
      `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(message)}`
    );
  }

  // STEP 2 — Validate active Supabase user session
  const supabaseSession = createServerSupabaseClient();
  const { data: authData, error: userError } = await supabaseSession.auth.getUser();

  if (userError || !authData?.user) {
    console.error("[Dribbble Callback] Auth session missing:", userError?.message ?? "no user");
    return createCleanRedirect("/login?redirectTo=/dashboard/connected-accounts");
  }

  const user = authData.user;

  // STEP 3 — CSRF State Validation
  if (!state || !cookieState || state !== cookieState) {
    console.error("[Dribbble Callback] State validation failed");
    return createCleanRedirect(
      `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
        "Security validation failed (state mismatch). Please try connecting again."
      )}`
    );
  }

  // STEP 4 — Code & UID Validation
  if (!code) {
    console.error("[Dribbble Callback] Missing authorization code");
    return createCleanRedirect(
      `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
        "Missing authorization code. Please try connecting again."
      )}`
    );
  }

  if (cookieUid && cookieUid !== user.id) {
    console.error("[Dribbble Callback] Session user ID mismatch");
    return createCleanRedirect(
      `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
        "Session mismatch during OAuth flow. Please try connecting again."
      )}`
    );
  }

  const supabase = createServerSupabaseClient();

  try {
    const redirectUri =
      process.env.DRIBBBLE_REDIRECT_URI || `${origin}/api/auth/callback/dribbble`;

    // STEP 5 — Exchange Authorization Code for Access Token
    let tokens: Awaited<ReturnType<typeof exchangeDribbbleOAuthCode>>;
    try {
      tokens = await exchangeDribbbleOAuthCode(code, redirectUri);
    } catch (exchangeErr) {
      const msg = exchangeErr instanceof Error ? exchangeErr.message : String(exchangeErr);
      console.error("[Dribbble Callback] Token exchange failed:", msg);
      return createCleanRedirect(
        `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
          `Dribbble code exchange failed: ${msg}`
        )}`
      );
    }

    // STEP 6 — Fetch Dribbble User Profile
    let profile: Awaited<ReturnType<typeof fetchDribbbleUser>>;
    try {
      profile = await fetchDribbbleUser(tokens.access_token);
    } catch (profileErr) {
      const msg = profileErr instanceof Error ? profileErr.message : String(profileErr);
      console.error("[Dribbble Callback] Profile fetch failed:", msg);
      return createCleanRedirect(
        `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
          `Dribbble profile fetch failed: ${msg}`
        )}`
      );
    }

    // STEP 7 — Duplicate Account Check
    const { data: existingAccount } = await supabase
      .from("connected_accounts")
      .select("id, user_id")
      .eq("provider", "dribbble")
      .eq("provider_account_id", profile.id)
      .neq("user_id", user.id)
      .maybeSingle();

    if (existingAccount) {
      console.warn("[Dribbble Callback] Duplicate account detected for another user.");
      return createCleanRedirect(
        `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
          "This Dribbble account is already connected to another SkillProof user."
        )}`
      );
    }

    // STEP 8 — Encrypt Access Token Server-Side
    let encryptedAccessToken: string;
    try {
      encryptedAccessToken = encryptToken(tokens.access_token);
    } catch (encryptErr) {
      const msg = encryptErr instanceof Error ? encryptErr.message : String(encryptErr);
      console.error("[Dribbble Callback] Encryption failed:", msg);
      return createCleanRedirect(
        `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
          `Token encryption failed: ${msg}`
        )}`
      );
    }

    // STEP 9 — Atomic Database Upsert
    const displayUsername = profile.username ? `@${profile.username}` : (profile.name || `User ${profile.id}`);

    const { error: dbError } = await supabase
      .from("connected_accounts")
      .upsert(
        {
          user_id: user.id,
          provider: "dribbble",
          provider_account_id: profile.id,
          provider_username: displayUsername,
          profile_url: profile.html_url,
          avatar_url: profile.avatar_url,
          access_token: encryptedAccessToken,
          refresh_token: null,
          token_expires_at: null,
          refresh_token_expires_at: null,
          scopes: ["public"],
          is_active: true,
          connection_status: "connected",
          last_synced_at: null,
          last_sync_error: null,
          metadata: {
            name: profile.name,
            username: profile.username,
            bio: profile.bio,
            location: profile.location,
            website: profile.website,
          },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,provider" }
      );

    if (dbError) {
      console.error("[Dribbble Callback] DB upsert error:", dbError.message);
      if (
        dbError.code === "23505" ||
        dbError.message.includes("uq_provider_account") ||
        dbError.message.includes("duplicate key")
      ) {
        return createCleanRedirect(
          `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
            "This Dribbble account is already connected to another SkillProof user."
          )}`
        );
      }
      return createCleanRedirect(
        `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
          `Database error: ${dbError.message}`
        )}`
      );
    }

    // Revalidate server-side page caches
    try {
      revalidatePath("/dashboard/connected-accounts");
      revalidatePath("/dashboard");
      revalidatePath("/dashboard/evidence");
    } catch {
      /* ignore outside request context */
    }

    // STEP 10 — Clean Redirect
    return createCleanRedirect(
      "/dashboard/connected-accounts?status=connected&provider=dribbble"
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[Dribbble Callback] Unexpected error:", message);
    return createCleanRedirect(
      `/dashboard/connected-accounts?status=error&provider=dribbble&error=${encodeURIComponent(
        `Unexpected error: ${message}`
      )}`
    );
  }
}
