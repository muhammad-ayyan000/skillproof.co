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
  return {
    title: `Verify SkillProof Certificate (${certNumber}) | SkillProof`,
    description: "Verify an evidence-backed SkillProof certificate.",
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
