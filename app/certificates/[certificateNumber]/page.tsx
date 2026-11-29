import { Metadata } from "next";
import { getPublicCertificate } from "@/lib/actions/certificates";
import { PublicCertificateViewer } from "@/components/certificates/public-certificate-viewer";

interface CertificatePageProps {
  params: {
    certificateNumber: string;
  };
}

export async function generateMetadata({
  params,
}: CertificatePageProps): Promise<Metadata> {
  const certNumber = params.certificateNumber;
  const canonicalUrl = `https://skiillproof.com/certificates/${certNumber}`;
  const title = `Verify SkillProof Certificate (${certNumber}) | SkillProof`;
  const description = "Verify an evidence-backed SkillProof certificate.";

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicCertificatePage({
  params,
}: CertificatePageProps) {
  const certNumber = params.certificateNumber;
  const result = await getPublicCertificate(certNumber);

  return (
    <PublicCertificateViewer
      initialResult={result}
      certificateNumber={certNumber}
    />
  );
}
