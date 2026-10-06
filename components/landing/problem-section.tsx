import { AlertTriangle, CheckCircle, XCircle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

export function ProblemSection() {
  return (
    <section id="problem" className="py-16 sm:py-24 bg-white border-y border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            The Trust Gap in Modern Talent
          </span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Why Traditional Skill Claims Are Broken
          </h2>
          <p className="mt-4 text-base text-slate-600 leading-relaxed">
            Anyone can add a bullet point or endorsement to a profile. Without transparent evidence, hiring teams spend weeks filtering exaggerated claims, while top performers struggle to stand out.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Legacy Unverified Approach */}
          <Card className="border-red-200/80 bg-red-50/20">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2.5 text-red-700">
                <XCircle className="h-5 w-5" />
                <CardTitle className="text-lg text-red-900">
                  The Old Way: Unverified Claims
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3.5 text-sm text-slate-600">
              <div className="flex items-start gap-3">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-red-400 shrink-0" />
                <p>
                  <strong>Self-Reported Buzzwords:</strong> Keywords on resumes without proof of actual capability or depth.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-red-400 shrink-0" />
                <p>
                  <strong>Passive Endorsements:</strong> Social endorsements given casually with zero audit trail.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-red-400 shrink-0" />
                <p>
                  <strong>Repetitive Hiring Filters:</strong> Candidates take 10 different take-home tests for 10 different companies.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* SkillProof Verified Approach */}
          <Card className="border-emerald-200/80 bg-emerald-50/20">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2.5 text-emerald-700">
                <CheckCircle className="h-5 w-5" />
                <CardTitle className="text-lg text-emerald-900">
                  The SkillProof Way: Evidence & Verification
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3.5 text-sm text-slate-600">
              <div className="flex items-start gap-3">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                <p>
                  <strong>Backed by Real Artifacts:</strong> Real code repositories, live deployments, and project deliverables.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                <p>
                  <strong>Practical Assessment Results:</strong> Demonstrated ability on standardized practical tasks and benchmarks.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                <p>
                  <strong>Portable Verifiable Proof:</strong> One shareable proof profile you can present anywhere, with full evidence transparency.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
