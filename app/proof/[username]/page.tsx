import { Metadata } from "next";
import { getPublicProofProfile } from "@/lib/actions/proof";
import { PublicProofProfileClient } from "@/components/proof/public-proof-profile-client";

interface ProofPageProps {
  params: {
    username: string;
  };
}

export async function generateMetadata({
  params,
}: ProofPageProps): Promise<Metadata> {
  const username = params.username;
  const result = await getPublicProofProfile(username);
  const profile = result.data;

  // FIX 3: Never expose real full name for private profiles to viewers
  const isPublic = Boolean(profile?.isPublic);
  const displayName = isPublic ? (profile?.fullName || `@${username}`) : `@${username}`;
  const title = isPublic
    ? `${displayName} — Verified Skills & Technical Proof | SkillProof`
    : `@${username} — Private Proof Profile | SkillProof`;
  const description = isPublic
    ? `View verified skills, code proof evaluations, and trust records for ${displayName} on SkillProof. Don't just claim a skill. Prove it.`
    : `SkillProof profile for @${username}. This profile is currently private.`;

  const canonicalUrl = `https://skiillproof.com/proof/${username}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      type: "profile",
      username,
      url: canonicalUrl,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicProofProfilePage({
  params,
}: ProofPageProps) {
  const username = params.username;
  const result = await getPublicProofProfile(username);

  return (
    <PublicProofProfileClient
      rawUsername={username}
      initialProfile={result.data}
      initialError={result.error}
    />
  );
}
