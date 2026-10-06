import { NextResponse, type NextRequest } from "next/server";
import crypto from "crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Helper to compute a base64url-encoded SHA-256 hash for PKCE S256 code_challenge.
 */
function generateCodeChallenge(verifier: string): string {
  return crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * GET /api/auth/github/start
 *
 * Initiates the GitHub OAuth Web Application flow with PKCE (S256) and CSRF protection.
 * Strictly uses zero-scope public-only access (no scopes requested).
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

  const clientId = process.env.GITHUB_CLIENT_ID;
  const redirectUri = process.env.GITHUB_REDIRECT_URI || `${origin}/api/auth/github/callback`;

  if (!clientId) {
    return NextResponse.redirect(
      `${origin}/dashboard/connected-accounts?error=${encodeURIComponent(
        "GitHub integration is not configured. Missing GITHUB_CLIENT_ID."
      )}`
    );
  }

  // 2. Generate cryptographically random State and PKCE Verifier
  const state = crypto.randomBytes(32).toString("hex");
  const codeVerifier = crypto
    .randomBytes(32)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const codeChallenge = generateCodeChallenge(codeVerifier);

  // 3. Construct GitHub Authorization URL (Zero scopes requested)
  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("allow_signup", "false");

  // 4. Set temporary security cookies (10 min lifetime)
  const response = NextResponse.redirect(authUrl.toString());

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 600, // 10 minutes
  };

  response.cookies.set("sp_gh_state", state, cookieOptions);
  response.cookies.set("sp_gh_verifier", codeVerifier, cookieOptions);
  response.cookies.set("sp_gh_uid", user.id, cookieOptions);

  return response;
}
