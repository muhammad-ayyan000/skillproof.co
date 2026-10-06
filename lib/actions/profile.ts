"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Database } from "@/types/database";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export type ProfileActionResult = {
  error: string | null;
  success?: boolean;
  profile?: ProfileRow | null;
};

/**
 * Ensures that a public profile exists for the authenticated user.
 * If one does not exist, it safely initializes it with default values derived from the email.
 */
export async function getOrCreateProfile(): Promise<ProfileActionResult> {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase client not configured.", profile: null };
  }

  // Fetch currently authenticated user
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated.", profile: null };
  }

  // Retrieve the full_name from auth metadata (set during signup)
  const metadataFullName =
    (user.user_metadata?.full_name as string | undefined)?.trim() || "";

  // Attempt to fetch profile
  const { data: profile, error: fetchError } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .single();

  if (fetchError && fetchError.code !== "PGRST116") {
    // PGRST116 is code for "no rows returned", which is expected if profile doesn't exist
    return { error: fetchError.message, profile: null };
  }

  if (profile) {
    // If the profile exists but full_name is empty AND auth metadata has it,
    // backfill the name (e.g. profile was created before the name feature).
    if (!profile.full_name?.trim() && metadataFullName) {
      const { data: updatedProfile } = await supabase
        .from("profiles")
        .update({ full_name: metadataFullName })
        .eq("user_id", user.id)
        .select()
        .single();
      return { error: null, profile: updatedProfile ?? profile };
    }
    return { error: null, profile };
  }

  // Profile does not exist — initialize one safely
  const email = user.email || "";
  const baseUsername = email.split("@")[0] || "user";
  let cleanUsername = baseUsername.replace(/[^a-zA-Z0-9_]/g, "");
  
  if (cleanUsername.length < 3) {
    cleanUsername = `user_${user.id.substring(0, 8)}`;
  }

  // Try inserting. If there's a conflict on username, append a suffix.
  let success = false;
  let finalUsername = cleanUsername;
  let attempts = 0;
  let insertedProfile: ProfileRow | null = null;

  while (!success && attempts < 5) {
    const usernameSuffix = attempts > 0 ? `${Math.floor(Math.random() * 1000)}` : "";
    finalUsername = `${cleanUsername}${usernameSuffix}`.substring(0, 30);

    const { data, error: insertError } = await supabase
      .from("profiles")
      .insert({
        user_id: user.id,
        email,
        full_name: metadataFullName,
        username: finalUsername,
        headline: "",
        bio: "",
        location: "",
      })
      .select()
      .single();

    if (!insertError) {
      insertedProfile = data;
      success = true;
    } else if (insertError.message.includes("profiles_username_key") || insertError.message.includes("duplicate key")) {
      attempts++;
    } else {
      return { error: insertError.message, profile: null };
    }
  }

  if (!success) {
    return { error: "Failed to generate unique profile username.", profile: null };
  }

  return { error: null, profile: insertedProfile };
}

/**
 * Updates the current authenticated user's profile fields.
 */
export async function updateProfile(formData: FormData): Promise<ProfileActionResult> {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase client not configured." };
  }

  // Fetch currently authenticated user
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Not authenticated." };
  }

  const fullName = formData.get("fullName") as string;
  const username = formData.get("username") as string;
  const headline = formData.get("headline") as string;
  const bio = formData.get("bio") as string;
  const location = formData.get("location") as string;
  const isPublicRaw = formData.get("isPublic");

  // Perform basic validations
  if (fullName && fullName.length > 100) {
    return { error: "Full Name cannot exceed 100 characters." };
  }
  if (headline && headline.length > 150) {
    return { error: "Headline cannot exceed 150 characters." };
  }
  if (bio && bio.length > 1000) {
    return { error: "Bio cannot exceed 1000 characters." };
  }
  if (location && location.length > 100) {
    return { error: "Location cannot exceed 100 characters." };
  }

  const updatePayload: Record<string, unknown> = {
    full_name: fullName || "",
    headline: headline || "",
    bio: bio || "",
    location: location || "",
    updated_at: new Date().toISOString(),
  };

  if (isPublicRaw !== null && isPublicRaw !== undefined) {
    updatePayload.is_public = isPublicRaw === "true" || isPublicRaw === "on";
  }

  // Handle username update safely
  if (username && username.trim()) {
    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      return { error: "Username must be 3-30 characters long and contain only letters, numbers, and underscores." };
    }

    // Check if another user already has this username
    const { data: existingUser } = await supabase
      .from("profiles")
      .select("user_id")
      .eq("username", cleanUsername)
      .neq("user_id", user.id)
      .maybeSingle();

    if (existingUser) {
      return { error: `Username '${cleanUsername}' is already taken. Please select another.` };
    }

    updatePayload.username = cleanUsername;
  }

  // Update profile
  const { data: updatedProfile, error: updateError } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("user_id", user.id)
    .select()
    .single();

  if (updateError) {
    return { error: updateError.message };
  }

  // Revalidate profile page, layout, and proof page to reflect changes immediately
  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard");
  if (updatedProfile?.username) {
    revalidatePath(`/proof/${updatedProfile.username}`);
  }

  return { error: null, success: true, profile: updatedProfile };
}
