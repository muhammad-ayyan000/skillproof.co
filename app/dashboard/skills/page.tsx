"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Sparkles,
  Plus,
  AlertCircle,
  RefreshCw,
  FolderGit2,
  ShieldCheck,
  ArrowRight,
  Trash2,
  Layers,
  CheckCircle2,
  FileSearch,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AddSkillDialog } from "@/components/skills/add-skill-dialog";
import { SkillProofDialog } from "@/components/skills/skill-proof-dialog";
import {
  getSkillCatalog,
  getUserSkills,
  autoLinkEvidenceForUser,
  deleteUserSkill,
} from "@/lib/actions/skills";
import { createClient } from "@/lib/supabase/client";
import { UserSkillWithEvidence } from "@/types/database";

export default function SkillsPage() {
  const [catalog, setCatalog] = useState<any[]>([]);
  const [userSkills, setUserSkills] = useState<UserSkillWithEvidence[]>([]);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [selectedProofSkill, setSelectedProofSkill] = useState<UserSkillWithEvidence | null>(null);
  const [isProofDialogOpen, setIsProofDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("All Categories");
  const isMountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const supabase = createClient();

      const [catalogData, authResult] = await Promise.all([
        getSkillCatalog(),
        supabase.auth.getUser(),
      ]);

      if (!isMountedRef.current) return;

      setCatalog(catalogData || []);

      const user = authResult?.data?.user;
      if (user) {
        const userSkillsData = await getUserSkills(user.id);
        if (isMountedRef.current) {
          setUserSkills(userSkillsData || []);
        }
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        console.error("Failed to fetch skills data:", err);
        setError("Unable to load your skills matrix. Please try again.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    fetchData();
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchData]);

  const handleScanEvidence = async () => {
    setIsScanning(true);
    setScanMessage(null);
    try {
      const res = await autoLinkEvidenceForUser();
      if (res.error) {
        setScanMessage(`Scan note: ${res.error}`);
      } else {
        setScanMessage(`Scan complete! ${res.linkedCount} evidence link${res.linkedCount !== 1 ? "s" : ""} verified.`);
        await fetchData();
      }
    } catch {
      setScanMessage("Scan completed.");
    } finally {
      setIsScanning(false);
      setTimeout(() => setScanMessage(null), 5000);
    }
  };

  const handleDeleteSkill = async (e: React.MouseEvent, skillId: string) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to remove this skill from your matrix?")) return;
    try {
      await deleteUserSkill(skillId);
      await fetchData();
    } catch (err) {
      console.error("Failed to delete skill:", err);
    }
  };

  const handleOpenProof = (skill: UserSkillWithEvidence) => {
    setSelectedProofSkill(skill);
    setIsProofDialogOpen(true);
  };

  const categories = ["All Categories", ...Array.from(new Set(catalog.map((s) => s.category))).sort()];

  const filteredUserSkills =
    selectedCategory === "All Categories"
      ? userSkills
      : userSkills.filter((s) => s.category === selectedCategory);

  const supportedCount = userSkills.filter((s) => s.status === "supported").length;
  const verifiedCount = userSkills.filter((s) => s.status === "verified").length;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Skills Matrix"
        description="Manage your declared competencies, link verified repository and portfolio evidence, and track verification progression."
      >
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={handleScanEvidence}
            disabled={isScanning || isLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? "animate-spin" : ""}`} />
            <span>{isScanning ? "Scanning..." : "Scan & Link Evidence"}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => setIsAddDialogOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Skill</span>
          </Button>
        </div>
      </PageHeader>

      {scanMessage && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300 flex items-center justify-between animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>{scanMessage}</span>
          </div>
          <button onClick={() => setScanMessage(null)} className="text-indigo-500 hover:text-indigo-700">
            &times;
          </button>
        </div>
      )}

      {/* Summary Stat Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Total Declared</span>
          <span className="text-lg font-bold text-slate-900 dark:text-slate-100">{userSkills.length}</span>
        </div>
        <div className="p-3.5 rounded-xl border border-indigo-100 bg-indigo-50/40 dark:bg-indigo-950/30 dark:border-indigo-900/40">
          <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 block">Evidence Supported</span>
          <span className="text-lg font-bold text-indigo-700 dark:text-indigo-300">{supportedCount}</span>
        </div>
        <div className="p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/40 dark:bg-emerald-950/30 dark:border-emerald-900/40">
          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 block">Formally Verified</span>
          <span className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{verifiedCount}</span>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Unverified</span>
          <span className="text-lg font-bold text-slate-700 dark:text-slate-300">
            {userSkills.filter((s) => s.status === "unverified").length}
          </span>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-4 dark:border-slate-800">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === cat
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-6 text-center dark:border-red-900/60 dark:bg-red-950/30">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-2" />
          <h3 className="text-sm font-semibold text-red-900 dark:text-red-300">{error}</h3>
          <p className="text-xs text-red-600 dark:text-red-400 mt-1">There was a problem communicating with the verification service.</p>
          <Button variant="outline" size="sm" onClick={fetchData} className="mt-4 gap-1.5 text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs animate-pulse dark:border-slate-800 dark:bg-slate-900">
              <div className="flex justify-between items-center mb-3">
                <div className="h-5 w-20 bg-slate-200 rounded dark:bg-slate-800" />
                <div className="h-4 w-16 bg-slate-100 rounded dark:bg-slate-800" />
              </div>
              <div className="h-6 w-32 bg-slate-200 rounded mb-2 dark:bg-slate-800" />
              <div className="h-3 w-24 bg-slate-100 rounded mb-4 dark:bg-slate-800" />
              <div className="w-full bg-slate-100 rounded-full h-1.5 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : userSkills.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-7 w-7" />}
          badge="Skill Matrix"
          title="No skills added to your matrix yet"
          description="Declare the programming languages, frameworks, or design disciplines you want to back with verifiable evidence."
          actionLabel="Add Your First Skill"
          onAction={() => setIsAddDialogOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredUserSkills.map((skill) => {
            const evCount = skill.evidenceCount || 0;
            const progressPercent =
              skill.status === "verified"
                ? 100
                : skill.status === "supported"
                ? 65
                : skill.status === "pending"
                ? 50
                : 15;

            return (
              <Card
                key={skill.id}
                className="group relative flex flex-col justify-between hover:shadow-md transition-all hover:border-slate-300 dark:hover:border-slate-700"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant={skill.status}>
                      {skill.status === "verified"
                        ? "Verified"
                        : skill.status === "supported"
                        ? "Supported"
                        : skill.status === "pending"
                        ? "Pending"
                        : "Unverified"}
                    </Badge>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded dark:bg-slate-800 dark:text-slate-400">
                        {skill.category}
                      </span>
                      <button
                        onClick={(e) => handleDeleteSkill(e, skill.id)}
                        className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-opacity p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Remove skill"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <CardTitle className="text-lg mt-2.5 flex items-center justify-between">
                    <span>{skill.name}</span>
                    <span className="text-xs font-normal text-slate-400">{skill.level}</span>
                  </CardTitle>
                  <CardDescription className="text-xs flex items-center gap-1.5 mt-1">
                    <FolderGit2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {evCount === 0
                        ? "0 evidence artifacts linked"
                        : `${evCount} evidence artifact${evCount !== 1 ? "s" : ""} attached`}
                    </span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-3 pb-3">
                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Verification Progress</span>
                      <span>{progressPercent}%</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 dark:bg-slate-800">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-500 ${
                          skill.status === "verified"
                            ? "bg-emerald-500"
                            : skill.status === "supported"
                            ? "bg-indigo-500"
                            : skill.status === "pending"
                            ? "bg-amber-500"
                            : "bg-slate-300 dark:bg-slate-700"
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="pt-2 border-t border-slate-100 flex flex-col gap-1.5 dark:border-slate-800/80">
                  <div className="flex items-center gap-1.5 w-full">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 text-xs gap-1.5 h-8 font-medium"
                      onClick={() => handleOpenProof(skill)}
                    >
                      <Layers className="h-3.5 w-3.5 text-slate-500" />
                      <span>Evidence ({evCount})</span>
                    </Button>

                    {skill.status !== "verified" && (
                      <Link href="/dashboard/assessments" className="flex-1">
                        <Button
                          variant="subtle"
                          size="sm"
                          className="w-full text-xs gap-1 h-8 text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                        >
                          <span>Assessment</span>
                          <ArrowRight className="h-3 w-3" />
                        </Button>
                      </Link>
                    )}
                  </div>

                  {/* Proof Details link — shown for all skills with evidence chain */}
                  <Link href={`/dashboard/proof/${skill.id}`} className="w-full">
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`w-full text-xs gap-1.5 h-7 ${
                        skill.status === "verified"
                          ? "text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                          : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                      }`}
                    >
                      {skill.status === "verified" ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <FileSearch className="h-3.5 w-3.5" />
                      )}
                      <span>View Proof Details</span>
                    </Button>
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
          {filteredUserSkills.length === 0 && selectedCategory !== "All Categories" && (
            <div className="col-span-full py-12 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl dark:border-slate-800 dark:text-slate-400">
              No skills found in this category.
            </div>
          )}
        </div>
      )}

      {/* How Skill Verification Works Explanatory Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
        <Card className="bg-slate-50/50 dark:bg-slate-900/40">
          <CardHeader>
            <Badge variant="outline" className="w-fit mb-1">Step 1</Badge>
            <CardTitle className="text-sm">Declare Skill Matrix</CardTitle>
            <CardDescription className="text-xs">
              Select languages, frameworks, and domains you practice (e.g. Next.js, PostgreSQL, TypeScript).
            </CardDescription>
          </CardHeader>
        </Card>

        <Card className="bg-slate-50/50 dark:bg-slate-900/40">
          <CardHeader>
            <Badge variant="outline" className="w-fit mb-1">Step 2</Badge>
            <CardTitle className="text-sm">Connect & Link Evidence</CardTitle>
            <CardDescription className="text-xs">
              Sync GitHub repos, Dribbble shots, Behance designs, or Vercel URLs to automatically support your skills.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card className="bg-slate-50/50 dark:bg-slate-900/40">
          <CardHeader>
            <Badge variant="outline" className="w-fit mb-1">Step 3</Badge>
            <CardTitle className="text-sm">Objective Verification</CardTitle>
            <CardDescription className="text-xs">
              Pass hands-on benchmarks to elevate supported skills to formally Verified credentials.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      {/* Add Skill Dialog */}
      <AddSkillDialog
        isOpen={isAddDialogOpen}
        onClose={() => setIsAddDialogOpen(false)}
        catalog={catalog}
        onSkillAdded={fetchData}
      />

      {/* Skill Proof & Evidence Detail Dialog */}
      <SkillProofDialog
        isOpen={isProofDialogOpen}
        onClose={() => setIsProofDialogOpen(false)}
        skill={selectedProofSkill}
        onEvidenceUpdated={fetchData}
      />
    </div>
  );
}
