import Link from "next/link";
import {
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  FileCode2,
  Layers,
  Award,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-12 pb-20 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
      {/* Background Subtle Gradient Blobs */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 w-[800px] h-[500px] bg-gradient-to-tr from-indigo-100/60 via-sky-100/40 to-emerald-100/40 blur-3xl opacity-70 pointer-events-none rounded-full" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          {/* Trust Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/80 px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-xs backdrop-blur-xs">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
            <span>The Trust & Verification Platform for Real Skills</span>
          </div>

          {/* Headline */}
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Don&apos;t just claim a skill.{" "}
            <span className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-indigo-900 bg-clip-text text-transparent">
              Prove it.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="mt-6 text-lg text-slate-600 sm:text-xl leading-relaxed">
            Resumes and self-reported lists are outdated. SkillProof creates verifiable, evidence-linked skill records built on real proof — practical assessments, code contributions, and shipped projects.
          </p>

          {/* CTAs */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link href="/signup">
              <Button size="lg" className="w-full sm:w-auto text-base gap-2 px-7">
                <span>Start Proving Skills</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="outline" size="lg" className="w-full sm:w-auto text-base">
                Explore Demo Dashboard
              </Button>
            </Link>
          </div>

          {/* Trust Badges */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-xs text-slate-500 font-medium">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Real Project Evidence
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Practical Assessments
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Verifiable Records
            </span>
          </div>
        </div>

        {/* Hero Interactive Proof Preview Mockup */}
        <div className="mt-14 mx-auto max-w-5xl">
          {/* Demo Label */}
          <div className="flex items-center justify-center mb-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1 text-[11px] font-semibold text-slate-500 shadow-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 inline-block" />
              Sample Preview — illustrative data only
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-5 shadow-xl shadow-slate-200/50">
          <div className="rounded-xl border border-slate-100 bg-slate-900 text-white p-5 sm:p-7 overflow-hidden">
            {/* Top Mock Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-indigo-600 flex items-center justify-center font-bold text-lg text-white">
                  SP
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base text-white">Alex Chen</h3>
                    <Badge variant="success" className="text-[10px] py-0 px-2">
                      Verified Engineer
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-400">Full-Stack Distributed Systems</p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                <span>Verification Record #SP-9821-X</span>
              </div>
            </div>

            {/* Proof Metric Cards */}
            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-lg bg-slate-800/80 p-4 border border-slate-700/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Skill Verified</span>
                  <FileCode2 className="h-4 w-4 text-indigo-400" />
                </div>
                <p className="text-lg font-bold text-white mt-1">TypeScript & Next.js</p>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-slate-700 overflow-hidden">
                    <div className="h-full bg-indigo-500 w-[92%]" />
                  </div>
                  <span className="text-xs text-indigo-300 font-mono font-semibold">92%</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">Backed by 4 production repos</p>
              </div>

              <div className="rounded-lg bg-slate-800/80 p-4 border border-slate-700/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Practical Assessment</span>
                  <Layers className="h-4 w-4 text-sky-400" />
                </div>
                <p className="text-lg font-bold text-white mt-1">PostgreSQL Optimization</p>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-slate-700 overflow-hidden">
                    <div className="h-full bg-sky-500 w-[88%]" />
                  </div>
                  <span className="text-xs text-sky-300 font-mono font-semibold">88%</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">Completed hands-on query challenge</p>
              </div>

              <div className="rounded-lg bg-slate-800/80 p-4 border border-slate-700/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Evidence Audit</span>
                  <Award className="h-4 w-4 text-emerald-400" />
                </div>
                <p className="text-lg font-bold text-white mt-1">System Architecture</p>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-slate-700 overflow-hidden">
                    <div className="h-full bg-emerald-500 w-[95%]" />
                  </div>
                  <span className="text-xs text-emerald-300 font-mono font-semibold">95%</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">Verified architecture design artifacts</p>
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>
    </section>
  );
}
