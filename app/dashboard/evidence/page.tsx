"use client";

import * as React from "react";
import Link from "next/link";
import {
  FolderGit2,
  Star,
  GitFork,
  Globe,
  ExternalLink,
  Search,
  RefreshCw,
  Palette,
  Sparkles,
  Link2,
  CheckCircle2,
  Plus,
  Layers,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getConnectedAccountEvidence } from "@/lib/actions/connected-accounts";
import { getUserSkills, linkEvidenceToSkill, unlinkEvidenceFromSkill } from "@/lib/actions/skills";
import { createClient } from "@/lib/supabase/client";
import { EvidenceWithSkills, UserSkillWithEvidence } from "@/types/database";

function EvidenceCard({
  item,
  userSkills,
  onUpdated,
}: {
  item: EvidenceWithSkills;
  userSkills: UserSkillWithEvidence[];
  onUpdated: () => void;
}) {
  const [isLinking, setIsLinking] = React.useState(false);
  const [selectedSkillId, setSelectedSkillId] = React.useState("");
  const [isActionLoading, setIsActionLoading] = React.useState(false);

  const languages = (item.languages as Record<string, number>) || {};
  const topLanguages = Object.entries(languages)
    .sort(([, a], [, b]) => (typeof b === "number" && typeof a === "number" ? b - a : 0))
    .slice(0, 3)
    .map(([lang]) => lang);

  const displayLanguages =
    topLanguages.length > 0 ? topLanguages : item.primary_language ? [item.primary_language] : [];

  const linkedSkillIds = new Set((item.linkedSkills || []).map((s) => s.skillId));
  const unlinkedSkills = userSkills.filter((s) => !linkedSkillIds.has(s.id));

  const handleAttachSkill = async () => {
    if (!selectedSkillId) return;
    setIsActionLoading(true);
    try {
      await linkEvidenceToSkill(selectedSkillId, item.id);
      setIsLinking(false);
      setSelectedSkillId("");
      onUpdated();
    } catch (err) {
      console.error("Failed to link skill:", err);
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDetachSkill = async (skillId: string) => {
    setIsActionLoading(true);
    try {
      await unlinkEvidenceFromSkill(skillId, item.id);
      onUpdated();
    } catch (err) {
      console.error("Failed to detach skill:", err);
    } finally {
      setIsActionLoading(false);
    }
  };

  const getProviderIcon = () => {
    if (item.provider === "dribbble" || item.provider === "behance") {
      return <Palette className="h-4 w-4 text-pink-600 dark:text-pink-400" />;
    }
    if (item.provider === "vercel") {
      return <Globe className="h-4 w-4 text-slate-800 dark:text-slate-200" />;
    }
    return <FolderGit2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
  };

  return (
    <div className="group rounded-2xl border border-slate-200/80 bg-white p-5 flex flex-col gap-3.5 hover:shadow-md hover:border-slate-300 transition-all dark:bg-slate-950 dark:border-slate-800 dark:hover:border-slate-700">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 mt-0.5">
            {getProviderIcon()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-700 dark:hover:text-indigo-400 truncate block transition-colors"
              >
                {item.title}
              </a>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 shrink-0">
                {item.provider}
              </span>
            </div>
            {item.description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                {item.description}
              </p>
            )}
          </div>
        </div>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="shrink-0 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      {/* Language / Provider Tags */}
      {displayLanguages.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {displayLanguages.map((lang) => (
            <span
              key={lang}
              className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              {lang}
            </span>
          ))}
          {item.is_fork && (
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              Fork
            </span>
          )}
          {item.is_archived && (
            <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
              Archived
            </span>
          )}
        </div>
      )}

      {/* Topics */}
      {item.topics && item.topics.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {item.topics.slice(0, 4).map((topic) => (
            <span
              key={topic}
              className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400"
            >
              {topic}
            </span>
          ))}
          {item.topics.length > 4 && (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-400 dark:bg-slate-800">
              +{item.topics.length - 4}
            </span>
          )}
        </div>
      )}

      {/* Linked Skills Section */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Layers className="h-3 w-3" />
            <span>Supported Skills ({item.linkedSkills?.length || 0})</span>
          </span>
          {unlinkedSkills.length > 0 && !isLinking && (
            <button
              onClick={() => setIsLinking(true)}
              className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 flex items-center gap-1"
            >
              <Plus className="h-3 w-3" />
              <span>Link to Skill</span>
            </button>
          )}
        </div>

        {item.linkedSkills && item.linkedSkills.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {item.linkedSkills.map((ls) => (
              <span
                key={ls.id}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[11px] font-medium dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>{ls.skillName}</span>
                <button
                  onClick={() => handleDetachSkill(ls.skillId)}
                  disabled={isActionLoading}
                  className="text-emerald-500 hover:text-red-500 ml-0.5"
                  title="Detach from skill"
                >
                  &times;
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400 italic">
            Not currently linked to any declared skill.
          </p>
        )}

        {/* Quick Link Selector */}
        {isLinking && (
          <div className="flex items-center gap-1.5 pt-1.5">
            <select
              value={selectedSkillId}
              onChange={(e) => setSelectedSkillId(e.target.value)}
              className="text-xs rounded-lg border border-slate-200 bg-slate-50 p-1.5 flex-1 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200"
            >
              <option value="">Select a skill...</option>
              {unlinkedSkills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.category})
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="primary"
              className="text-xs h-7 px-2.5"
              onClick={handleAttachSkill}
              disabled={!selectedSkillId || isActionLoading}
            >
              Attach
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-xs h-7 px-2"
              onClick={() => setIsLinking(false)}
            >
              Cancel
            </Button>
          </div>
        )}
      </div>

      {/* Footer Stats */}
      <div className="flex items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
        {item.stars_count > 0 && (
          <span className="flex items-center gap-1">
            <Star className="h-3 w-3" />
            {item.stars_count.toLocaleString()}
          </span>
        )}
        {item.forks_count > 0 && (
          <span className="flex items-center gap-1">
            <GitFork className="h-3 w-3" />
            {item.forks_count.toLocaleString()}
          </span>
        )}
        {item.pushed_at && (
          <span className="text-[11px] text-slate-400 dark:text-slate-500 ml-auto">
            Updated {new Date(item.pushed_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </span>
        )}
      </div>
    </div>
  );
}

export default function EvidencePage() {
  const [evidence, setEvidence] = React.useState<EvidenceWithSkills[]>([]);
  const [userSkills, setUserSkills] = React.useState<UserSkillWithEvidence[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");

  const loadData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      const [evRes, skillsRes] = await Promise.all([
        getConnectedAccountEvidence(),
        user ? getUserSkills(user.id) : Promise.resolve([]),
      ]);

      if (evRes.data) setEvidence(evRes.data);
      if (skillsRes) setUserSkills(skillsRes);
    } catch (err) {
      console.error("Error loading evidence:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = evidence.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      (item.description ?? "").toLowerCase().includes(q) ||
      (item.primary_language ?? "").toLowerCase().includes(q) ||
      (item.provider ?? "").toLowerCase().includes(q) ||
      (item.topics ?? []).some((t) => t.toLowerCase().includes(q)) ||
      (item.linkedSkills ?? []).some((ls) => ls.skillName.toLowerCase().includes(q))
    );
  });

  const hasEvidence = evidence.length > 0;
  const totalLinkedItems = evidence.filter((e) => (e.linkedSkills?.length || 0) > 0).length;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Evidence & Artifacts"
        description="Public repositories, creative portfolios, and production deployments synced from your connected accounts backing your declared skills."
      >
        <div className="flex items-center gap-2">
          {hasEvidence && (
            <Badge variant="outline" className="text-xs font-mono">
              {evidence.length} artifact{evidence.length !== 1 ? "s" : ""}
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={loadData}
            disabled={isLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link href="/dashboard/connected-accounts">
            <Button variant="primary" size="sm" className="gap-1.5 text-xs">
              <Link2 className="h-3.5 w-3.5" />
              <span>Connect Accounts</span>
            </Button>
          </Link>
        </div>
      </PageHeader>

      {/* Summary Pills */}
      {hasEvidence && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Total Synced Artifacts</span>
            <span className="text-lg font-bold text-slate-900 dark:text-slate-100">{evidence.length}</span>
          </div>
          <div className="p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/40 dark:bg-emerald-950/30 dark:border-emerald-900/40">
            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 block">Supporting Skills</span>
            <span className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{totalLinkedItems}</span>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Unlinked Artifacts</span>
            <span className="text-lg font-bold text-slate-700 dark:text-slate-300">
              {evidence.length - totalLinkedItems}
            </span>
          </div>
        </div>
      )}

      {/* Search Bar (only when evidence exists) */}
      {hasEvidence && (
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Filter by name, language, topic, or skill…"
            className="pl-9 text-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {/* Evidence Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-slate-100 animate-pulse dark:bg-slate-800" />
          ))}
        </div>
      ) : !hasEvidence ? (
        <EmptyState
          icon={<FolderGit2 className="h-7 w-7" />}
          badge="Evidence Repository"
          title="No evidence synced yet"
          description="Connect your GitHub, Dribbble, Behance, or Vercel accounts to pull in verifiable evidence artifacts for your declared skills."
          actionLabel="Go to Connected Accounts"
          actionHref="/dashboard/connected-accounts"
          whyItMatters="Evidence from real-world platforms helps verifiers and employers validate your technical competency beyond self-declared resumes."
        />
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center text-slate-500 dark:text-slate-400">
          <Search className="h-8 w-8 mb-3 opacity-40" />
          <p className="text-sm font-medium">No results for &quot;{search}&quot;</p>
          <p className="text-xs mt-1">Try a different language, topic, provider, or repository name.</p>
        </div>
      ) : (
        <>
          {search && (
            <p className="text-xs text-slate-500 dark:text-slate-400 -mt-4">
              Showing {filtered.length} of {evidence.length} artifacts
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <EvidenceCard
                key={item.id}
                item={item}
                userSkills={userSkills}
                onUpdated={loadData}
              />
            ))}
          </div>
        </>
      )}

      {/* Supported Evidence Formats */}
      {!hasEvidence && !isLoading && (
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Supported Evidence Providers
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: <FolderGit2 className="h-5 w-5" />,
                color: "indigo",
                title: "GitHub Repositories",
                desc: "Public codebases, commit activity, language breakdowns, and stars backing your engineering skills.",
              },
              {
                icon: <Palette className="h-5 w-5" />,
                color: "pink",
                title: "Dribbble & Behance",
                desc: "Published design shots, curated project galleries, and visual craft artifacts supporting UI/UX competencies.",
              },
              {
                icon: <Globe className="h-5 w-5" />,
                color: "emerald",
                title: "Vercel Deployments",
                desc: "Live, verified production web applications demonstrating end-to-end full-stack shipping capabilities.",
              },
            ].map(({ icon, color, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:bg-slate-950 dark:border-slate-800"
              >
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg bg-${color}-50 text-${color}-600 mb-3 dark:bg-${color}-950/40 dark:text-${color}-400`}
                >
                  {icon}
                </div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">{title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
