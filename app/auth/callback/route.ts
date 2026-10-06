import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * GET /auth/callback
 *
 * Supabase redirects here after a user clicks the confirmation link in their
 * email. The URL contains a `code` query parameter that must be exchanged for
 * a real session.
 *
 * After a successful exchange the user is redirected to /dashboard.
 * On failure they are sent back to /login with an error message.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // Successfully confirmed — send the user to the dashboard (or wherever
      // they were heading before the email flow started).
      return NextResponse.redirect(`${origin}${next}`);
    }

    // Something went wrong with the exchange (expired link, already used, etc.)
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(
        "Email confirmation link is invalid or has expired. Please sign in or request a new link."
      )}`
    );
  }

  // No code present — this URL was visited directly. Send to login.
  return NextResponse.redirect(`${origin}/login`);
}
