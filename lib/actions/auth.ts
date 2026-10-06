"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// ─── Sign Up ──────────────────────────────────────────────────────────────────

export type AuthActionResult = {
  error: string | null;
  success?: boolean;
};

export async function signUp(formData: FormData): Promise<AuthActionResult> {
  const rawName = formData.get("name") as string | null;
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  // Trim the name; treat whitespace-only as empty
  const name = rawName?.trim() ?? "";

  if (!name) {
    return { error: "Name is required." };
  }
  if (name.length > 100) {
    return { error: "Name cannot exceed 100 characters." };
  }
  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const supabase = createServerSupabaseClient();

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Pass the name as user metadata so the database trigger
      // (handle_new_user) stores it in the profiles.full_name column.
      data: {
        full_name: name,
      },
      // Redirect after email confirmation
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
    },
  });

  if (error) {
    // Translate Supabase error messages into user-friendly strings
    if (error.message.includes("already registered") || error.message.includes("User already registered")) {
      return { error: "An account with this email already exists. Try signing in." };
    }
    if (error.message.includes("Password should be")) {
      return { error: "Password is too weak. Use at least 8 characters with a mix of letters and numbers." };
    }
    if (error.message.includes("Unable to validate email")) {
      return { error: "Please enter a valid email address." };
    }
    return { error: error.message };
  }

  return { error: null, success: true };
}

// ─── Sign In ──────────────────────────────────────────────────────────────────

export async function signIn(formData: FormData): Promise<AuthActionResult> {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const supabase = createServerSupabaseClient();

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (
      error.message.includes("Invalid login credentials") ||
      error.message.includes("invalid_credentials")
    ) {
      return { error: "Incorrect email or password. Please try again." };
    }
    if (error.message.includes("Email not confirmed")) {
      return { error: "Please confirm your email address before signing in. Check your inbox." };
    }
    if (error.message.includes("too many requests") || error.status === 429) {
      return { error: "Too many login attempts. Please wait a moment before trying again." };
    }
    return { error: "An unexpected error occurred. Please try again." };
  }

  // Session is now set via cookies — redirect to dashboard
  redirect("/dashboard");
}

// ─── Sign Out ─────────────────────────────────────────────────────────────────

export async function signOut(): Promise<void> {
  const supabase = createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/login");
}
