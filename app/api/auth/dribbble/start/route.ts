import { NextResponse, type NextRequest } from "next/server";
import crypto from "crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/dribbble/start
 *
 * Initiates the Dribbble OAuth authorization code flow with state validation and CSRF protection.
 * Requests minimum read permissions (`public` scope).
 */
export async function GET(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const supabase = createServerSupabaseClient();

  // 1. Enforce active SkillProof user session
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.redirect(`${origin}/login?redirectTo=/dashboard/connected-accounts`);
  }

  const clientId = process.env.DRIBBBLE_CLIENT_ID;
  const redirectUri = process.env.DRIBBBLE_REDIRECT_URI || `${origin}/api/auth/callback/dribbble`;

  if (!clientId) {
    return NextResponse.redirect(
      `${origin}/dashboard/connected-accounts?error=${encodeURIComponent(
        "Dribbble integration is not configured. Missing DRIBBBLE_CLIENT_ID."
      )}`
    );
  }

  // 2. Generate cryptographically random State
  const state = crypto.randomBytes(32).toString("hex");

  // 3. Construct Dribbble Authorization URL
  const authUrl = new URL("https://dribbble.com/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("scope", "public");

  // 4. Set temporary security cookies (10 min lifetime)
  const response = NextResponse.redirect(authUrl.toString());

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 600, // 10 minutes
  };

  response.cookies.set("sp_dribbble_state", state, cookieOptions);
  response.cookies.set("sp_dribbble_uid", user.id, cookieOptions);

  return response;
}
