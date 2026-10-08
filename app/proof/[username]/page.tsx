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

  const displayName = profile?.fullName || `@${username}`;
  const title = `${displayName} — Verified Skills & Technical Proof | SkillProof`;
  const description = profile?.isPublic
    ? `View verified skills, code proof evaluations, and trust records for ${displayName} on SkillProof. Don't just claim a skill. Prove it.`
    : `SkillProof verified profile for ${displayName}. Don't just claim a skill. Prove it.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      username,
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
