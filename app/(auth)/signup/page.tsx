"use client";

import * as React from "react";
import Link from "next/link";
import { ShieldCheck, ArrowLeft, CheckCircle2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { signUp } from "@/lib/actions/auth";

// ─── Client-side validation ───────────────────────────────────────────────────

function validateForm(
  name: string,
  email: string,
  password: string,
  confirmPassword: string
): string | null {
  if (!name || name.trim().length === 0) return "Name is required.";
  if (name.trim().length > 100) return "Name cannot exceed 100 characters.";
  if (!email) return "Email address is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Please enter a valid email address.";
  if (!password) return "Password is required.";
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must contain at least one letter and one number.";
  }
  if (password !== confirmPassword) return "Passwords do not match.";
  return null;
}

// ─── Component ────────────────────────────────────────────────────────────────

import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function SignupPage() {
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [signedUp, setSignedUp] = React.useState(false);
  const [registeredEmail, setRegisteredEmail] = React.useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = (formData.get("name") as string) ?? "";
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    // Client-side validation first
    const validationError = validateForm(name, email, password, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);

    try {
      const result = await signUp(formData);
      if (result.error) {
        setError(result.error);
      } else {
        // Show the "check your email" success state
        setRegisteredEmail(email);
        setSignedUp(true);
      }
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  // ── Success state ────────────────────────────────────────────────────────────
  if (signedUp) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 dark:bg-slate-950 relative">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-sm dark:bg-emerald-950/60 dark:text-emerald-400">
            <MailCheck className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Check your email
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            We sent a confirmation link to{" "}
            <span className="font-semibold text-slate-700 dark:text-slate-200">{registeredEmail}</span>.
            Click the link to activate your account.
          </p>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xs text-xs text-slate-600 space-y-2 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <p className="font-semibold text-slate-700 dark:text-slate-200">What happens next?</p>
            <p>1. Open the confirmation email from SkillProof.</p>
            <p>2. Click the activation link — it expires in 24 hours.</p>
            <p>3. You&apos;ll be signed in and taken to your dashboard automatically.</p>
          </div>
          <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
            Already confirmed?{" "}
            <Link
              href="/login"
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    );
  }

  // ── Signup form ──────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 dark:bg-slate-950 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      {/* Back to Home Link */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors dark:text-slate-400 dark:hover:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to SkillProof home</span>
        </Link>
      </div>

      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Create your SkillProof Account
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Start proving your skills with verifiable evidence
        </p>
      </div>

      {/* Signup Card */}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <Card className="shadow-lg border-slate-200/80 dark:border-slate-800">
          <CardContent className="pt-6">
            <form className="space-y-4" onSubmit={handleSubmit} noValidate>
              {/* Global error banner */}
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <Input
                label="Full Name"
                name="name"
                type="text"
                placeholder="Enter your full name"
                autoComplete="name"
                required
                maxLength={100}
                disabled={isLoading}
              />

              <Input
                label="Email address"
                name="email"
                type="email"
                placeholder="name@example.com"
                autoComplete="email"
                required
                disabled={isLoading}
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Password
                </label>
                <input
                  id="signup-password"
                  name="password"
                  type="password"
                  placeholder="At least 8 characters with a number"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  disabled={isLoading}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 transition-colors dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800/50"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-confirm-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Confirm Password
                </label>
                <input
                  id="signup-confirm-password"
                  name="confirmPassword"
                  type="password"
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  required
                  disabled={isLoading}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 transition-colors dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800/50"
                />
              </div>

              {/* Value prop reminder */}
              <div className="rounded-lg bg-indigo-50/70 p-3 border border-indigo-100 text-xs text-indigo-800 space-y-1 dark:border-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-300">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Free SkillProof Foundation Account</span>
                </div>
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  Includes full access to evidence logging, skill matrix, and community verification.
                </p>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  className="w-full"
                  isLoading={isLoading}
                  disabled={isLoading}
                >
                  {isLoading ? "Creating account…" : "Create Account & Continue"}
                </Button>
              </div>
            </form>
          </CardContent>

          <CardFooter className="flex flex-col border-t border-slate-100 bg-slate-50/50 py-4 text-center rounded-b-xl dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-indigo-600 hover:text-indigo-500 hover:underline dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Sign in here
              </Link>
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
