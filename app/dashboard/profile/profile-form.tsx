"use client";

import * as React from "react";
import { User, ShieldCheck, Share2, ExternalLink, AlertCircle, CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { updateProfile } from "@/lib/actions/profile";
import { IdentityVerificationCard } from "@/components/identity/identity-verification-card";
import { Database } from "@/types/database";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

interface ProfileFormProps {
  initialProfile: ProfileRow | null;
}

export function ProfileForm({ initialProfile }: ProfileFormProps) {
  // Local state for displaying/saving values
  const [profile, setProfile] = React.useState<ProfileRow | null>(initialProfile);
  const [fullName, setFullName] = React.useState(initialProfile?.full_name || "");
  const [username, setUsername] = React.useState(initialProfile?.username || "");
  const [headline, setHeadline] = React.useState(initialProfile?.headline || "");
  const [bio, setBio] = React.useState(initialProfile?.bio || "");
  const [location, setLocation] = React.useState(initialProfile?.location || "");

  // Status states
  const [isLoading, setIsLoading] = React.useState(false);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Derive display details for the Preview Card
  const displayEmail = profile?.email || "";
  const displayUsername = profile?.username || username || "username";
  
  // Fallback to name derived from email if full_name is empty
  const displayName = profile?.full_name?.trim()
    ? profile.full_name
    : displayEmail
    ? displayEmail.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : "No Name Set";

  const displayHeadline = profile?.headline?.trim()
    ? profile.headline
    : "No headline configured";

  const displayBio = profile?.bio?.trim()
    ? profile.bio
    : "No biography configured. Use the form to write yours.";

  const displayLocation = profile?.location?.trim()
    ? profile.location
    : "No location set";

  // Initials generator
  const initials = React.useMemo(() => {
    const parts = displayName.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0]?.[0] ?? "U").toUpperCase();
  }, [displayName]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    const formData = new FormData();
    formData.append("fullName", fullName);
    formData.append("username", username);
    formData.append("headline", headline);
    formData.append("bio", bio);
    formData.append("location", location);

    try {
      const result = await updateProfile(formData);
      
      if (result.error) {
        setErrorMessage(result.error);
      } else if (result.profile) {
        setProfile(result.profile);
        // Sync username state to what the server confirmed (lowercased)
        if (result.profile.username) {
          setUsername(result.profile.username);
        }
        setSuccessMessage("Your profile information has been successfully updated.");
        // Clear message after 5 seconds
        setTimeout(() => setSuccessMessage(null), 5000);
      } else {
        setErrorMessage("An unexpected error occurred while saving.");
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsLoading(false);
    }
  }

  // Clear messages handler
  const dismissAlerts = () => {
    setSuccessMessage(null);
    setErrorMessage(null);
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Public Profile & Verification"
        description="Manage your professional verification identity and preview how your verified skills appear to teams and recruiters."
      >
        <Button variant="outline" size="sm" className="gap-1.5 text-xs" disabled>
          <Share2 className="h-3.5 w-3.5" />
          <span>Share Profile Link</span>
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Profile Card Preview (1 col) */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-slate-200 shadow-xs h-fit">
            <CardHeader className="text-center pb-2">
              <div className="mx-auto">
                <Avatar fallbackText={initials} size="xl" className="h-20 w-20 text-xl mx-auto" />
              </div>
              <CardTitle className="mt-3 text-lg truncate" title={displayName}>
                {displayName}
              </CardTitle>
              <CardDescription className="text-xs line-clamp-2" title={displayHeadline}>
                {displayHeadline}
              </CardDescription>
              <div className="mt-2 flex items-center justify-center gap-1.5">
                <Badge variant="default" className="text-[11px] gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  <span>SkillProof Active User</span>
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="pt-4 border-t border-slate-100 text-xs space-y-3 text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">Email Address:</span>
                <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 truncate">{displayEmail}</p>
              </div>
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">Location:</span>
                <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{displayLocation}</p>
              </div>
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">Public URL:</span>
                <p className="font-mono text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 break-all">
                  https://skillproof.dev/p/{displayUsername}
                </p>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 block mt-0.5">
                  (Public profile rendering coming soon)
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">Bio:</span>
                <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 whitespace-pre-line leading-relaxed">
                  {displayBio}
                </p>
              </div>
            </CardContent>

            <CardFooter className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="w-full space-y-2">
                <Button variant="outline" size="sm" className="w-full text-xs gap-1.5" disabled>
                  <span>View Public Page</span>
                  <ExternalLink className="h-3 w-3" />
                </Button>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">
                  Public profile verification is a future feature
                </p>
              </div>
            </CardFooter>
          </Card>

          {/* Identity Verification (Persona) */}
          <IdentityVerificationCard />
        </div>

        {/* Edit Profile Form (2 cols) */}
        <div className="lg:col-span-2">
          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle className="text-base">Profile Information</CardTitle>
              <CardDescription className="text-xs">
                Update your public profile display details.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSubmit}>
              <CardContent className="space-y-4">
                {/* Feedback Banners */}
                {successMessage && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-medium">Success</p>
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">{successMessage}</p>
                    </div>
                  </div>
                )}

                {errorMessage && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-medium">Error</p>
                      <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">{errorMessage}</p>
                    </div>
                  </div>
                )}

                <Input
                  label="Full Name"
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  disabled={isLoading}
                  required
                />

                <div className="space-y-1.5">
                  <Input
                    label="Username"
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. john_doe"
                    disabled={isLoading}
                    required
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Your public profile URL:{" "}
                    <span className="font-mono text-indigo-600 dark:text-indigo-400">
                      /proof/{username.trim().toLowerCase() || displayUsername}
                    </span>
                    . Letters, numbers, and underscores only (3–30 characters).
                  </p>
                </div>
                
                <Input
                  label="Headline"
                  id="headline"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g. Senior Frontend Engineer"
                  disabled={isLoading}
                />
                
                <div className="space-y-1.5">
                  <label htmlFor="bio" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Professional Bio
                  </label>
                  <textarea
                    id="bio"
                    rows={4}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Describe your technologies, distributed systems experience, or core engineering skills."
                    disabled={isLoading}
                    className="flex w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800/50"
                  />
                </div>
                
                <Input
                  label="Location"
                  id="location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. New York, NY (Remote)"
                  disabled={isLoading}
                />
              </CardContent>
              <CardFooter className="pt-2 border-t border-slate-100 flex justify-end dark:border-slate-800">
                <Button type="submit" variant="primary" size="sm" className="text-xs" isLoading={isLoading} disabled={isLoading}>
                  {isLoading ? "Saving changes..." : "Save Profile Changes"}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
