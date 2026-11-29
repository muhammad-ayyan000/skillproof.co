"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  ExternalLink,
  ShieldCheck,
  FolderGit2,
  Star,
  GitFork,
  CheckCircle2,
  Trash2,
  Plus,
  ArrowRight,
  Info,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  UserSkillWithEvidence,
  SkillEvidenceLink,
  ProviderEvidenceRow,
} from "@/types/database";
import {
  getSkillEvidenceDetails,
  linkEvidenceToSkill,
  unlinkEvidenceFromSkill,
} from "@/lib/actions/skills";

interface SkillProofDialogProps {
  isOpen: boolean;
  onClose: () => void;
  skill: UserSkillWithEvidence | null;
  onEvidenceUpdated: () => void;
}

export function SkillProofDialog({
  isOpen,
  onClose,
  skill,
  onEvidenceUpdated,
}: SkillProofDialogProps) {
  const [activeTab, setActiveTab] = useState<"linked" | "available">("linked");
  const [links, setLinks] = useState<SkillEvidenceLink[]>([]);
  const [allEvidence, setAllEvidence] = useState<ProviderEvidenceRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    if (!skill) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await getSkillEvidenceDetails(skill.id);
      if (res.error) {
        setError(res.error);
      } else {
        setLinks(res.links || []);
        setAllEvidence(res.allUserEvidence || []);
      }
    } catch {
      setError("Failed to load evidence details.");
    } finally {
      setIsLoading(false);
    }
  }, [skill]);

  useEffect(() => {
    if (isOpen && skill) {
      loadDetails();
      setActiveTab("linked");
    }
  }, [isOpen, skill, loadDetails]);

  if (!isOpen || !skill) return null;

  const linkedEvidenceIds = new Set(links.map((l) => l.evidenceId));
  const availableEvidence = allEvidence.filter((e) => !linkedEvidenceIds.has(e.id));

  const handleUnlink = async (evidenceId: string) => {
    setActionLoadingId(evidenceId);
    try {
      const res = await unlinkEvidenceFromSkill(skill.id, evidenceId);
      if (res.error) {
        setError(res.error);
      } else {
        await loadDetails();
        onEvidenceUpdated();
      }
    } catch {
      setError("Failed to detach evidence.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleLink = async (evidenceId: string) => {
    setActionLoadingId(evidenceId);
    try {
      const res = await linkEvidenceToSkill(skill.id, evidenceId);
      if (res.error) {
        setError(res.error);
      } else {
        await loadDetails();
        onEvidenceUpdated();
      }
    } catch {
      setError("Failed to attach evidence.");
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity dark:bg-black/75"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 animate-in fade-in zoom-in-95 duration-200 dark:bg-slate-900 dark:ring-slate-800 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 p-6 pb-4 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant={skill.status}>
                {skill.status === "verified"
                  ? "Verified"
                  : skill.status === "supported"
                  ? "Supported"
                  : skill.status === "pending"
                  ? "Pending Review"
                  : "Unverified"}
              </Badge>
              <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded dark:bg-slate-800 dark:text-slate-400">
                {skill.category}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {skill.name} Proof & Evidence
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {skill.status === "verified"
                ? "This skill is formally verified by passing an objective technical benchmark."
                : skill.status === "supported"
                ? `${links.length} verified artifact${links.length !== 1 ? "s" : ""} support this skill. Take an assessment to elevate to Verified.`
                : "No verified evidence currently linked. Attach artifacts below or sync connected accounts."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-100 px-6 bg-slate-50/50 dark:bg-slate-900/50 dark:border-slate-800">
          <button
            onClick={() => setActiveTab("linked")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "linked"
                ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <span>Linked Proof Artifacts</span>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
              {links.length}
            </Badge>
          </button>
          <button
            onClick={() => setActiveTab("available")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "available"
                ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <span>Attach More Evidence</span>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
              {availableEvidence.length}
            </Badge>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="space-y-3 py-6">
              {[1, 2].map((n) => (
                <div key={n} className="h-28 rounded-xl bg-slate-100 animate-pulse dark:bg-slate-800" />
              ))}
            </div>
          ) : activeTab === "linked" ? (
            links.length === 0 ? (
              <div className="py-12 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                <FolderGit2 className="h-8 w-8 mx-auto text-slate-400 mb-2 opacity-50" />
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No evidence linked to {skill.name} yet
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 mb-4">
                  Connect your GitHub, Dribbble, or Vercel accounts to automatically discover evidence, or manually attach artifacts from your inventory.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveTab("available")}
                  className="text-xs gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Browse Available Artifacts
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {links.map((link) => {
                  const ev = link.evidence;
                  if (!ev) return null;
                  const isActionLoading = actionLoadingId === ev.id;
                  const reasons = link.metadata?.reasons as string[] | undefined;

                  return (
                    <div
                      key={link.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs transition-all hover:border-slate-300 dark:bg-slate-950 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 mt-0.5">
                            <FolderGit2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <a
                                href={ev.url}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 truncate transition-colors"
                              >
                                {ev.title}
                              </a>
                              <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            </div>
                            {ev.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                                {ev.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUnlink(ev.id)}
                          disabled={isActionLoading}
                          className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40 shrink-0 text-xs h-8 px-2.5 gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Detach</span>
                        </Button>
                      </div>

                      {/* Match Provenance Metadata */}
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                              link.confidence === "high"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400"
                            }`}
                          >
                            <Sparkles className="h-3 w-3" />
                            {link.confidence.toUpperCase()} CONFIDENCE ({link.relevanceScore}%)
                          </span>
                          <span className="text-slate-400 capitalize bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[10px]">
                            {link.linkType === "auto" ? "Auto-Detected" : "Manual Attachment"}
                          </span>
                        </div>

                        {ev.primary_language && (
                          <span className="text-slate-500 dark:text-slate-400">
                            Lang: <strong className="text-slate-700 dark:text-slate-300">{ev.primary_language}</strong>
                          </span>
                        )}
                      </div>

                      {reasons && reasons.length > 0 && (
                        <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                          {reasons.map((r, i) => (
                            <div key={i} className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />
                              <span>{r}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : availableEvidence.length === 0 ? (
            <div className="py-12 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500 mb-2 opacity-60" />
              <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                All discovered artifacts are already attached
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 mb-4">
                Connect additional accounts or repositories to expand your evidence inventory.
              </p>
              <Link href="/dashboard/connected-accounts">
                <Button variant="outline" size="sm" className="text-xs gap-1.5">
                  Manage Connected Accounts
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 p-3 bg-indigo-50/50 rounded-xl text-xs text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300">
                <Info className="h-4 w-4 shrink-0" />
                <span>Select an artifact from your synced accounts to manually attach it as proof for <strong>{skill.name}</strong>.</span>
              </div>
              {availableEvidence.map((ev) => {
                const isActionLoading = actionLoadingId === ev.id;
                return (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all dark:bg-slate-950 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {ev.title}
                        </span>
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {ev.provider}
                        </span>
                      </div>
                      {ev.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {ev.description}
                        </p>
                      )}
                      <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                        {ev.primary_language && <span>{ev.primary_language}</span>}
                        {ev.stars_count > 0 && (
                          <span className="flex items-center gap-1">
                            <Star className="h-3 w-3" /> {ev.stars_count}
                          </span>
                        )}
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleLink(ev.id)}
                      disabled={isActionLoading}
                      className="shrink-0 text-xs h-8 px-3 gap-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Attach</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 pt-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {skill.status === "verified" ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                Official verification confirmed.
              </span>
            ) : (
              <span>
                To earn <strong>VERIFIED</strong> status, complete an assessment.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
              Close
            </Button>
            {skill.status !== "verified" && (
              <Link href="/dashboard/assessments">
                <Button variant="primary" size="sm" className="text-xs gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Take Assessment</span>
                  <ArrowRight className="h-3 w-3" />
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
