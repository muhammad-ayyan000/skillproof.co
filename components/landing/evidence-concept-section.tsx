import {
  Code,
  CheckCircle2,
  Cpu,
  Layers,
  FileCheck,
  Shield,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function EvidenceConceptSection() {
  const pillars = [
    {
      title: "Real Code & Repositories",
      description:
        "Code quality, architecture patterns, testing coverage, and pull request histories directly from development platforms.",
      icon: Code,
      badge: "Development",
    },
    {
      title: "Practical Challenges",
      description:
        "Objective, reproducible assessment scores verifying problem-solving under real constraints.",
      icon: Cpu,
      badge: "Performance",
    },
    {
      title: "Verified Artifacts & Deliverables",
      description:
        "Documented architecture blueprints, published npm packages, design case studies, and live API endpoints.",
      icon: Layers,
      badge: "Execution",
    },
    {
      title: "Audit Provenance",
      description:
        "Every verified skill links back to the specific timestamps and evidence inputs used to establish credibility.",
      icon: Shield,
      badge: "Trust Engine",
    },
  ];

  return (
    <section id="evidence" className="py-16 sm:py-24 bg-white border-y border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Core Philosophy
          </span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            The Evidence & Verification Framework
          </h2>
          <p className="mt-4 text-base text-slate-600 leading-relaxed">
            SkillProof operates on a single principle: verification must always be traceable to concrete artifacts, practical execution, and auditable evidence.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 md:grid-cols-2 gap-6">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <Card key={pillar.title} className="border-slate-200/90 hover:border-indigo-200 transition-colors">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <Badge variant="outline">{pillar.badge}</Badge>
                  </div>
                  <CardTitle className="mt-3 text-lg font-bold">
                    {pillar.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {pillar.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Ecosystem Callout */}
        <div id="providers" className="mt-16 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 p-8 text-white sm:p-10">
          <div className="mx-auto max-w-3xl text-center">
            <h3 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Modular Integration Ecosystem
            </h3>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              SkillProof is built on a modular provider architecture designed to bridge the entire builder lifecycle: GitHub code, LinkedIn credentials, Behance designs, community contributions, and Vercel deployments.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <span className="rounded-lg bg-slate-800/80 border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-200">
                GitHub Repositories
              </span>
              <span className="rounded-lg bg-slate-800/80 border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-200">
                LinkedIn Career
              </span>
              <span className="rounded-lg bg-slate-800/80 border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-200">
                Behance Portfolios
              </span>
              <span className="rounded-lg bg-slate-800/80 border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-200">
                Dribbble Shots
              </span>
              <span className="rounded-lg bg-slate-800/80 border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-200">
                Vercel Deployments
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
