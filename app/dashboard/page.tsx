"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Sparkles,
  FolderGit2,
  FileCheck2,
  Award,
  Link2,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Clock,
  CircleDot,
  TrendingUp,
  Plus,
  Layers,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { getUserSkills } from "@/lib/actions/skills";
import { getOrCreateProfile } from "@/lib/actions/profile";
import { toggleProfileVisibility } from "@/lib/actions/proof";
import { UserSkillWithEvidence, Database } from "@/types/database";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export default function DashboardOverviewPage() {
  const [userSkills, setUserSkills] = useState<UserSkillWithEvidence[]>([]);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [connectedCount, setConnectedCount] = useState<number>(0);
  const [evidenceCount, setEvidenceCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const isMountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // Fetch profile
        const profileRes = await getOrCreateProfile();
        if (isMountedRef.current && profileRes.profile) {
          setProfile(profileRes.profile);
        }

        // Fetch enriched skills
        const skillsData = await getUserSkills(user.id);
        if (isMountedRef.current) setUserSkills(skillsData || []);

        // Fetch real connected accounts count from DB
        const { count: connCount } = await supabase
          .from("connected_accounts")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id);
        if (isMountedRef.current) setConnectedCount(connCount || 0);

        // Fetch real evidence items count from DB
        const { count: evCount } = await supabase
          .from("provider_evidence")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id);
        if (isMountedRef.current) setEvidenceCount(evCount || 0);
      }
    } catch {
      /* silent – overview is non-critical */
    } finally {
      if (isMountedRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    fetchData();
    return () => { isMountedRef.current = false; };
  }, [fetchData]);

  const verifiedCount   = userSkills.filter((s) => s.status === "verified").length;
  const supportedCount  = userSkills.filter((s) => s.status === "supported").length;
  const pendingCount    = userSkills.filter((s) => s.status === "pending").length;
  const unverifiedCount = userSkills.filter((s) => s.status === "unverified").length;
  const totalSkills     = userSkills.length;
  const proofProgress   = totalSkills > 0 ? Math.round((verifiedCount / totalSkills) * 100) : 0;

  const stats = [
    {
      title: "Verified Skills",
      value: isLoading ? "—" : String(verifiedCount),
      note: verifiedCount === 0 ? "Take practical assessments" : `${verifiedCount} of ${totalSkills} confirmed`,
      icon: ShieldCheck,
      href: "/dashboard/skills",
      color: "text-emerald-600 bg-emerald-50 group-hover:bg-emerald-100 dark:text-emerald-400 dark:bg-emerald-950/50 dark:group-hover:bg-emerald-950/80",
    },
    {
      title: "Evidence Supported",
      value: isLoading ? "—" : String(supportedCount),
      note: supportedCount === 0 ? "Link provider artifacts" : `${supportedCount} skill${supportedCount !== 1 ? "s" : ""} backed by proof`,
      icon: Layers,
      href: "/dashboard/skills",
      color: "text-indigo-600 bg-indigo-50 group-hover:bg-indigo-100 dark:text-indigo-400 dark:bg-indigo-950/50 dark:group-hover:bg-indigo-950/80",
    },
    {
      title: "Evidence Submitted",
      value: isLoading ? "—" : String(evidenceCount),
      note: evidenceCount === 0 ? "No artifacts synced yet" : `${evidenceCount} artifact${evidenceCount !== 1 ? "s" : ""} synced`,
      icon: FolderGit2,
      href: "/dashboard/evidence",
      color: "text-sky-600 bg-sky-50 group-hover:bg-sky-100 dark:text-sky-400 dark:bg-sky-950/50 dark:group-hover:bg-sky-950/80",
    },
    {
      title: "Connected Accounts",
      value: isLoading ? "—" : String(connectedCount),
      note: connectedCount === 0 ? "Link external platforms" : `${connectedCount} platform${connectedCount !== 1 ? "s" : ""} connected`,
      icon: Link2,
      href: "/dashboard/connected-accounts",
      color: "text-amber-600 bg-amber-50 group-hover:bg-amber-100 dark:text-amber-400 dark:bg-amber-950/50 dark:group-hover:bg-amber-950/80",
    },
  ];

  const onboardingSteps = [
    {
      title: "Add skills to your matrix",
      description: "Declare the technologies and domains you want to verify.",
      href: "/dashboard/skills",
      done: totalSkills > 0,
    },
    {
      title: "Connect external platforms",
      description: "Link GitHub, Dribbble, Behance, or Vercel to discover evidence.",
      href: "/dashboard/connected-accounts",
      done: connectedCount > 0,
    },
    {
      title: "Link proof artifacts to skills",
      description: "Match repositories, design shots, and deployments to your declared skills.",
      href: "/dashboard/skills",
      done: supportedCount > 0,
    },
    {
      title: "Complete a practical assessment",
      description: "Pass an objective assessment benchmark to earn Verified status.",
      href: "/dashboard/assessments",
      done: verifiedCount > 0,
    },
  ];

  const completedSteps = onboardingSteps.filter((s) => s.done).length;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Verification Overview"
        description="Track what you've declared, what you've evidenced, and what you've proven."
      >
        <Link href="/dashboard/evidence">
          <Button variant="outline" size="sm" className="text-xs">
            Browse Evidence
          </Button>
        </Link>
        <Link href="/dashboard/skills">
          <Button variant="primary" size="sm" className="text-xs gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            <span>Add Skill</span>
          </Button>
        </Link>
      </PageHeader>

      {/* Proof Progress Hero */}
      {!isLoading && totalSkills > 0 && (
        <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 via-white to-slate-50/80 p-5 sm:p-6 dark:border-indigo-900/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Your Proof Progress
                </span>
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {verifiedCount} <span className="text-base font-normal text-slate-500 dark:text-slate-400">of {totalSkills} skills verified</span>
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {supportedCount > 0
                  ? `${supportedCount} skill${supportedCount > 1 ? "s" : ""} supported by evidence — ready for assessment benchmarks`
                  : `${unverifiedCount} skill${unverifiedCount > 1 ? "s" : ""} waiting for evidence artifacts`}
              </p>
            </div>
            <div className="flex items-center gap-5">
              <div className="text-center">
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{proofProgress}%</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Proof Rate</p>
              </div>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
              <span>Verified Proportion</span>
              <span>{proofProgress}%</span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2 dark:bg-slate-800">
              <div
                className="bg-indigo-500 h-2 rounded-full transition-all duration-700 dark:bg-indigo-400"
                style={{ width: `${proofProgress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.title} href={stat.href} className="block group">
              <Card className="border-slate-200/80 transition-all hover:border-indigo-200 hover:shadow-md dark:border-slate-800 dark:hover:border-indigo-800">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    {stat.title}
                  </CardTitle>
                  <div className={`rounded-lg p-2 transition-colors ${stat.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {stat.value}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.note}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Public Proof Profile Banner Card */}
      {profile && profile.username && (
        <Card className="border-indigo-100 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl shadow-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={`text-[10px] font-semibold px-2.5 py-0.5 border ${
                    profile.is_public
                      ? "border-emerald-400/50 bg-emerald-950/40 text-emerald-300"
                      : "border-amber-400/50 bg-amber-950/40 text-amber-300"
                  }`}
                >
                  {profile.is_public ? "Public Profile: Active" : "Public Profile: Private"}
                </Badge>
                <span className="text-xs font-mono text-slate-400">/proof/{profile.username}</span>
              </div>
              <h3 className="text-lg font-bold text-white">Your SkillProof Public Profile</h3>
              <p className="text-xs text-slate-300 max-w-xl">
                Share your verified skills, 60/40 benchmark scores, and project evidence with employers and clients.
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Link href={`/proof/${profile.username}`}>
                <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-4">
                  <ShieldCheck className="h-3.5 w-3.5 mr-1.5" /> View Profile
                </Button>
              </Link>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const url = `${window.location.origin}/proof/${profile.username}`;
                  navigator.clipboard.writeText(url);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2500);
                }}
                className="text-xs border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                {copiedLink ? "Copied!" : "Copy Link"}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Roadmap + Activity */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Verification Roadmap */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Skill Verification Checklist</CardTitle>
                  <CardDescription>
                    Complete these steps to build an evidence-backed verified technical profile.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs shrink-0">
                  {completedSteps} / {onboardingSteps.length} Complete
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {onboardingSteps.map((step, idx) => (
                <Link
                  key={step.title}
                  href={step.href}
                  className="flex items-start justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-4 transition-all hover:bg-slate-50 hover:border-slate-200 group dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/80 dark:hover:border-slate-700"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                        step.done
                          ? "bg-emerald-100 border border-emerald-300 text-emerald-600 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-400"
                          : "border border-slate-300 text-slate-500 group-hover:border-indigo-400 group-hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:group-hover:border-indigo-500 dark:group-hover:text-indigo-400"
                      }`}
                    >
                      {step.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                    </div>
                    <div>
                      <h4
                        className={`text-sm font-semibold transition-colors ${
                          step.done
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-slate-800 group-hover:text-indigo-600 dark:text-slate-200 dark:group-hover:text-indigo-400"
                        }`}
                      >
                        {step.title}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {step.description}
                      </p>
                    </div>
                  </div>
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-1 dark:text-emerald-400" />
                  ) : (
                    <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all mt-1 dark:text-slate-500 dark:group-hover:text-indigo-400" />
                  )}
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Recent Activity */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Skill Activity</CardTitle>
              <CardDescription>
                Your declared skills and their current proof state.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-10 bg-slate-100 rounded-lg animate-pulse dark:bg-slate-800" />
                  ))}
                </div>
              ) : userSkills.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-8 text-center bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900/50">
                  <CircleDot className="h-7 w-7 text-slate-400 mb-2 dark:text-slate-500" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">No skills added yet</p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 max-w-[180px]">
                    Add your first skill to start building your proof record.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {userSkills.slice(0, 5).map((skill) => (
                    <div
                      key={skill.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/30"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[120px]">
                          {skill.name}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {skill.evidenceCount || 0} artifact{(skill.evidenceCount || 0) !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <Badge variant={skill.status}>
                        {skill.status === "verified"
                          ? "Verified"
                          : skill.status === "supported"
                          ? "Supported"
                          : skill.status === "pending"
                          ? "Pending"
                          : "Unverified"}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
            {userSkills.length > 0 && (
              <CardFooter className="pt-0">
                <Link href="/dashboard/skills" className="w-full">
                  <Button variant="ghost" size="sm" className="w-full text-xs text-indigo-600 dark:text-indigo-400">
                    View all skills & proof →
                  </Button>
                </Link>
              </CardFooter>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
