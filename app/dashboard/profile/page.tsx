import { getOrCreateProfile } from "@/lib/actions/profile";
import { ProfileForm } from "./profile-form";

// Set metadata for SEO as required
export const metadata = {
  title: "Profile & Verification Identity | SkillProof",
  description: "Manage your SkillProof verified professional identity and preview your public developer profile.",
};

export default async function ProfilePage() {
  const result = await getOrCreateProfile();
  const profile = result.profile ?? null;

  return <ProfileForm initialProfile={profile} />;
}
