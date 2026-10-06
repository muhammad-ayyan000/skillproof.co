"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileCheck2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Play,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Search,
  RefreshCw,
  Flame,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import {
  getAvailableAssessments,
  startAssessmentAttempt,
} from "@/lib/actions/assessments";

interface SkillAssessmentCardData {
  skill: {
    id: string;
    name: string;
    category: string;
    level: string;
    status: string;
    score: number | null;
  };
  blueprint: {
    title: string;
    description: string;
    durationMinutes: number;
    passingScore: number;
    cooldownHours: number;
    competencies: Array<{ id: string; name: string; weight: number; critical: boolean }>;
  };
  status: string;
  score: number | null;
  evidenceCount: number;
  activeAttemptId?: string;
  cooldownRemainingMinutes?: number;
  canAttempt: boolean;
  reason?: string;
}

export default function AssessmentsPage() {
  const router = useRouter();
  const [data, setData] = React.useState<SkillAssessmentCardData[]>([]);
  const [dailyAttemptsRemaining, setDailyAttemptsRemaining] = React.useState<number>(4);
  const [isLoading, setIsLoading] = React.useState(true);
  const [startingSkillId, setStartingSkillId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<"all" | "ready" | "in_progress" | "verified">("all");

  const loadAssessments = React.useCallback(async () => {
    setIsLoading(true);
    setActionError(null);
    try {
      const res = await getAvailableAssessments();
      setData(res.skillsWithAssessments as SkillAssessmentCardData[]);
      setDailyAttemptsRemaining(res.dailyAttemptsRemaining);
    } catch (err) {
      console.error("Failed to load assessments:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadAssessments();
  }, [loadAssessments]);

  const handleStart = async (skillId: string, activeAttemptId?: string) => {
    if (activeAttemptId) {
      router.push(`/dashboard/assessments/${activeAttemptId}`);
      return;
    }

    setStartingSkillId(skillId);
    setActionError(null);

    try {
      const res = await startAssessmentAttempt(skillId);
      // Contract guard: the server action must always return { success, error }.
      // If it returns undefined (e.g. uncaught server exception before our fix),
      // throw a typed error rather than crashing on `undefined.error`.
      if (!res || typeof res !== "object") {
        throw new Error("Assessment service returned an unexpected response. Please try again.");
      }
      if (res.error) {
        setActionError(res.error);
      } else if (res.data?.attemptId) {
        router.push(`/dashboard/assessments/${res.data.attemptId}`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to initiate assessment.");
    } finally {
      setStartingSkillId(null);
    }
  };

  const filtered = data.filter((item) => {
    const matchesSearch =
      !search.trim() ||
      item.skill.name.toLowerCase().includes(search.toLowerCase()) ||
      item.skill.category.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (filter === "ready") return item.status === "supported" || item.status === "unverified";
    if (filter === "in_progress") return Boolean(item.activeAttemptId);
    if (filter === "verified") return item.status === "verified";
    return true;
  });

  const activeCount = data.filter((d) => Boolean(d.activeAttemptId)).length;
  const verifiedCount = data.filter((d) => d.status === "verified").length;
  const readyCount = data.filter((d) => d.canAttempt && d.status !== "verified").length;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Practical Assessments & Benchmarks"
        description="Prove your technical depth through adaptive, uniquely generated scenario challenges. Passing verifies your skill on your public credential."
      >
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-100 bg-indigo-50/50 text-indigo-700 text-xs font-semibold dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300">
            <Flame className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>{dailyAttemptsRemaining} / 4 daily attempts remaining</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadAssessments}
            disabled={isLoading}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      {/* Global Error Notice */}
      {actionError && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs flex items-center justify-between dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-700 font-bold ml-2">
            &times;
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Ready to Benchmark</span>
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">{readyCount}</span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center dark:bg-indigo-950/40 dark:text-indigo-400">
            <Play className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Active In-Progress</span>
            <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">{activeCount}</span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center dark:bg-amber-950/40 dark:text-amber-400">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 block">Verified Benchmarks</span>
            <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{verifiedCount}</span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center dark:bg-emerald-950/40 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          {(
            [
              { id: "all", label: "All Skills" },
              { id: "ready", label: "Ready to Test" },
              { id: "in_progress", label: `In Progress (${activeCount})` },
              { id: "verified", label: `Verified (${verifiedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filter === tab.id
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <Input
            placeholder="Search skills or categories..."
            className="pl-8 text-xs h-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Grid of Assessments */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-64 rounded-2xl bg-slate-100 animate-pulse dark:bg-slate-800" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-8 w-8" />}
          badge="No Declared Skills"
          title="Declare skills first to take assessments"
          description="You have not added any skills to your matrix yet. Declare your technical competencies, link evidence from your connected accounts, and challenge benchmarks here."
          actionLabel="Go to Skills Matrix"
          actionHref="/dashboard/skills"
          whyItMatters="SkillProof assessments are tailored directly to the skills you declare and support with real-world artifacts."
        />
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-slate-500">
          <p className="text-sm font-medium">No skills match your filter criteria.</p>
          <Button variant="outline" size="sm" onClick={() => { setFilter("all"); setSearch(""); }} className="mt-3 text-xs">
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const isStarting = startingSkillId === item.skill.id;
            const isVerified = item.status === "verified";
            const hasActive = Boolean(item.activeAttemptId);

            return (
              <div
                key={item.skill.id}
                className="group rounded-2xl border border-slate-200/80 bg-white p-5 flex flex-col justify-between hover:shadow-md hover:border-slate-300 transition-all dark:bg-slate-950 dark:border-slate-800 dark:hover:border-slate-700"
              >
                <div>
                  {/* Top Status Badges */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <Badge variant={item.status as any}>
                      {isVerified ? "Verified ✓" : item.status === "supported" ? "Supported" : item.status}
                    </Badge>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {item.skill.category}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {item.skill.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                    {item.blueprint.description}
                  </p>

                  {/* Competency Tags */}
                  <div className="pt-3.5 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                      Evaluated Competencies ({item.blueprint.competencies.length})
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {item.blueprint.competencies.slice(0, 3).map((comp) => (
                        <span
                          key={comp.id}
                          className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        >
                          {comp.name}
                        </span>
                      ))}
                      {item.blueprint.competencies.length > 3 && (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-400 dark:bg-slate-800">
                          +{item.blueprint.competencies.length - 3}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Metrics & Actions */}
                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1 text-[11px]">
                      <Clock className="h-3 w-3" />
                      {item.blueprint.durationMinutes} mins
                    </span>
                    <span className="text-[11px] font-semibold">
                      Pass: {item.blueprint.passingScore}%
                    </span>
                  </div>

                  {/* Action Button */}
                  {isVerified ? (
                    <div className="w-full py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1.5 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Benchmark Passed ({item.score}%)</span>
                    </div>
                  ) : hasActive ? (
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full text-xs font-semibold gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                      onClick={() => handleStart(item.skill.id, item.activeAttemptId)}
                      disabled={isStarting}
                    >
                      <span>Resume Challenge</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full text-xs font-semibold gap-1.5"
                      onClick={() => handleStart(item.skill.id)}
                      disabled={!item.canAttempt || isStarting}
                      title={item.reason}
                    >
                      {isStarting ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>Generating Challenge…</span>
                        </>
                      ) : (
                        <>
                          <span>Start Assessment</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </Button>
                  )}

                  {/* Failure / Cooldown notice */}
                  {item.reason && !isVerified && !hasActive && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 text-center">
                      {item.reason}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
