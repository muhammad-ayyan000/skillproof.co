import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSkillVerificationEvidence } from "@/lib/actions/evidence";
import { PageHeader } from "@/components/ui/page-header";
import { ProofDetails } from "@/components/proof/proof-details";
import { ShieldCheck } from "lucide-react";

interface ProofPageProps {
  params: Promise<{ skillId: string }>;
}

export async function generateMetadata({ params }: ProofPageProps) {
  const { skillId } = await params;
  return {
    title: `Proof Details | SkillProof`,
    description: `View the complete verification evidence chain for skill ${skillId}.`,
  };
}

export default async function ProofPage({ params }: ProofPageProps) {
  const { skillId } = await params;

  // ── Auth guard ──────────────────────────────────────────────────────────
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  // ── Resolve evidence via server action ──────────────────────────────────
  const result = await getSkillVerificationEvidence(skillId);

  if (!result.success || !result.data) {
    // Could be ownership mismatch, invalid skillId, or DB error
    notFound();
  }

  const evidence = result.data;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Proof Details"
        description={`Full verification evidence chain for "${evidence.skillName}" — identity, assessment, project proof, AI evaluation, and certificate.`}
      >
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Evidence-First</span>
          </div>
        </div>
      </PageHeader>

      {/* Evidence UI */}
      <ProofDetails evidence={evidence} />
    </div>
  );
}
