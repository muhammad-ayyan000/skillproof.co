"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Share2,
  Copy,
  Check,
  ExternalLink,
  Award,
  BarChart2,
  FolderGit2,
  Lock,
  ArrowRight,
  AlertCircle,
  Settings2,
  EyeOff,
  LayoutDashboard,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getPublicProofProfile, toggleProfileVisibility } from "@/lib/actions/proof";
import { updateProfile } from "@/lib/actions/profile";
import { PublicProofProfile } from "@/types/database";

interface PublicProofProfileClientProps {
  rawUsername: string;
  initialProfile?: PublicProofProfile | null;
  initialError?: string | null;
}

export function PublicProofProfileClient({
  rawUsername,
  initialProfile = null,
  initialError = null,
}: PublicProofProfileClientProps) {
  const router = useRouter();
  const [profile, setProfile] = React.useState<PublicProofProfile | null>(initialProfile);
  const [currentUsername, setCurrentUsername] = React.useState(initialProfile?.username || rawUsername);
  const [isLoading, setIsLoading] = React.useState(!initialProfile && !initialError);
  const [error, setError] = React.useState<string | null>(initialError);
  const [copied, setCopied] = React.useState(false);
  const [expandedSkill, setExpandedSkill] = React.useState<string | null>(
    initialProfile?.verifiedSkills?.[0]?.name || null
  );

  // Edit Modal State (Owner Only)
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [editFullName, setEditFullName] = React.useState(initialProfile?.fullName || "");
  const [editUsername, setEditUsername] = React.useState(initialProfile?.username || rawUsername);
  const [editHeadline, setEditHeadline] = React.useState(initialProfile?.headline || "");
  const [editBio, setEditBio] = React.useState(initialProfile?.bio || "");
  const [editIsPublic, setEditIsPublic] = React.useState(initialProfile?.isPublic ?? false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const loadProfile = React.useCallback(async (targetUsername?: string) => {
    const uname = targetUsername || currentUsername;
    setIsLoading(true);
    setError(null);
    try {
      const res = await getPublicProofProfile(uname);
      if (res.error && !res.data) {
        setError(res.error);
      } else if (res.data) {
        setProfile(res.data);
        setCurrentUsername(res.data.username);
        setEditFullName(res.data.fullName);
        setEditUsername(res.data.username);
        setEditHeadline(res.data.headline);
        setEditBio(res.data.bio);
        setEditIsPublic(res.data.isPublic);

        const skills = res.data.verifiedSkills;
        if (skills.length > 0) {
          const firstSkill = skills[0].name;
          setExpandedSkill((prev) => prev || firstSkill);
        }
      }
    } catch {
      setError("Failed to load public proof profile.");
    } finally {
      setIsLoading(false);
    }
  }, [currentUsername]);

  React.useEffect(() => {
    if (!initialProfile && !initialError) {
      loadProfile();
    }
  }, [loadProfile, initialProfile, initialError]);

  const handleCopyLink = () => {
    const url = `${window.location.origin}/proof/${profile?.username || currentUsername}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/proof/${profile?.username || currentUsername}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${profile?.fullName || currentUsername}'s SkillProof Profile`,
          text: `Check out ${profile?.fullName || currentUsername}'s evidence-backed verified skills on SkillProof. Don't just claim a skill. Prove it.`,
          url,
        });
      } catch {
        handleCopyLink();
      }
    } else {
      handleCopyLink();
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setIsSaving(true);

    try {
      const formData = new FormData();
      formData.append("fullName", editFullName);
      formData.append("username", editUsername);
      formData.append("headline", editHeadline);
      formData.append("bio", editBio);
      formData.append("isPublic", editIsPublic ? "true" : "false");

      const res = await updateProfile(formData);
      if (res.error) {
        setSaveError(res.error);
      } else {
        const nextUsername = res.profile?.username || editUsername.trim().toLowerCase();
        setCurrentUsername(nextUsername);

        setProfile((prev) =>
          prev
            ? {
                ...prev,
                username: nextUsername,
                fullName: res.profile?.full_name ?? editFullName,
                headline: res.profile?.headline ?? editHeadline,
                bio: res.profile?.bio ?? editBio,
                isPublic: res.profile?.is_public ?? editIsPublic,
              }
            : null
        );

        setEditUsername(nextUsername);
        setEditFullName(res.profile?.full_name ?? editFullName);
        setEditHeadline(res.profile?.headline ?? editHeadline);
        setEditBio(res.profile?.bio ?? editBio);
        setEditIsPublic(res.profile?.is_public ?? editIsPublic);

        // Update public profile URL in browser
        const newUrl = `/proof/${nextUsername}`;
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", newUrl);
        }
        router.replace(newUrl);

        setIsEditOpen(false);
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleVisibility = async () => {
    if (!profile) return;
    const nextState = !profile.isPublic;
    const res = await toggleProfileVisibility(nextState);
    if (res.success) {
      setProfile((prev) => (prev ? { ...prev, isPublic: nextState } : null));
      setEditIsPublic(nextState);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] space-y-4">
        <div className="h-10 w-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading SkillProof Verified Profile…
        </p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-md mx-auto my-20 p-8 rounded-3xl border border-slate-200 bg-white text-center space-y-5 shadow-lg dark:bg-slate-900 dark:border-slate-800">
        <div className="h-14 w-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto dark:bg-amber-950/50 dark:text-amber-400">
          <AlertCircle className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">Profile Not Found</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {error || `The user '@${rawUsername}' does not exist or has not created a profile.`}
          </p>
        </div>
        <Link href="/dashboard">
          <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-5">
            <LayoutDashboard className="h-4 w-4 mr-2" /> Return to Dashboard
          </Button>
        </Link>
      </div>
    );
  }

  // Private Profile State for visitors
  if (!profile.isPublic && !profile.isOwner) {
    return (
      <div className="max-w-md mx-auto my-20 p-8 rounded-3xl border border-slate-200 bg-white text-center space-y-5 shadow-lg dark:bg-slate-900 dark:border-slate-800">
        <div className="h-14 w-14 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto dark:bg-slate-800 dark:text-slate-300">
          <Lock className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">Private Proof Profile</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            @{profile.username}&apos;s SkillProof verification profile is set to private.
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="outline" size="sm" className="text-xs">
            Return to SkillProof
          </Button>
        </Link>
      </div>
    );
  }

  const verifiedCount = profile.verifiedSkills.length;
  const formatDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    } catch {
      return "September 2026";
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-8 px-4 sm:px-6">
      {/* PRIVATE WARNING BANNER FOR OWNER */}
      {!profile.isPublic && profile.isOwner && (
        <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/80 text-amber-900 text-xs flex items-center justify-between gap-3 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Your profile is currently <strong>Private</strong>. Only you can view this page until enabled.</span>
          </div>
          <Button
            size="sm"
            onClick={handleToggleVisibility}
            className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white shrink-0"
          >
            Make Public
          </Button>
        </div>
      )}

      {/* BRAND SLOGAN HERO BANNER */}
      <div className="rounded-2xl bg-indigo-950/90 border border-indigo-900/80 px-6 py-3.5 text-white flex items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-xl bg-indigo-600/40 border border-indigo-500/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4 text-indigo-400" />
          </div>
          <div>
            <span className="text-xs font-semibold text-indigo-200 block">Verified Technical Credentials</span>
            <span className="text-sm font-extrabold tracking-wide text-white font-mono">
              &quot;Don&apos;t just claim a skill. Prove it.&quot;
            </span>
          </div>
        </div>
        <Badge variant="outline" className="border-indigo-700/60 text-indigo-300 text-[10px] hidden sm:inline-flex">
          Server-Verified Evidence
        </Badge>
      </div>

      {/* 1. PROFILE HEADER */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-b from-slate-50 via-white to-slate-50 p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center text-2xl font-extrabold shadow-md shrink-0">
              {profile.fullName ? profile.fullName.charAt(0).toUpperCase() : profile.username.charAt(0).toUpperCase()}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {profile.fullName}
                </h1>
                <Badge variant="verified" className="text-[11px] font-semibold px-2.5 py-0.5 flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" /> SkillProof Verified
                </Badge>
              </div>

              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">@{profile.username}</p>

              {profile.headline && (
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 pt-0.5">{profile.headline}</p>
              )}

              {profile.bio && (
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl line-clamp-2 leading-relaxed pt-1">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              onClick={handleShare}
              size="sm"
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs shadow-xs px-4"
            >
              <Share2 className="h-3.5 w-3.5 mr-1.5" /> Share Proof Profile
            </Button>

            <Button
              onClick={handleCopyLink}
              variant="outline"
              size="sm"
              className="text-xs"
            >
              {copied ? <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 mr-1.5" />}
              {copied ? "Copied Link!" : "Copy Link"}
            </Button>

            {profile.isOwner && (
              <>
                <Button
                  onClick={() => {
                    if (profile) {
                      setEditFullName(profile.fullName);
                      setEditUsername(profile.username);
                      setEditHeadline(profile.headline || "");
                      setEditBio(profile.bio || "");
                      setEditIsPublic(profile.isPublic);
                    }
                    setSaveError(null);
                    setIsEditOpen(true);
                  }}
                  variant="outline"
                  size="sm"
                  className="text-xs"
                >
                  <Settings2 className="h-3.5 w-3.5 mr-1.5" /> Edit Profile
                </Button>
                <Link href="/dashboard">
                  <Button variant="ghost" size="sm" className="text-xs">
                    <LayoutDashboard className="h-3.5 w-3.5 mr-1.5" /> Dashboard
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Credibility Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-6 border-t border-slate-200/60 mt-6 dark:border-slate-800">
          <div className="p-3.5 rounded-2xl bg-white border border-slate-100 shadow-2xs dark:bg-slate-900/60 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Verified Skills</span>
            <span className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400 font-mono">
              {verifiedCount} {verifiedCount === 1 ? "Skill" : "Skills"}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-white border border-slate-100 shadow-2xs dark:bg-slate-900/60 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Verification Basis</span>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mt-1">
              MCQ + Project Evidence
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-white border border-slate-100 shadow-2xs dark:bg-slate-900/60 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Identity Trust</span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-1">
              <ShieldCheck className="h-4 w-4 shrink-0" /> Verified Record
            </span>
          </div>
        </div>
      </div>

      {/* 2. VERIFIED SKILLS SHOWCASE */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            Verified Skills & Evidence ({verifiedCount})
          </h2>
        </div>

        {/* STATE B: NO VERIFIED SKILLS */}
        {verifiedCount === 0 ? (
          <div className="p-8 sm:p-12 rounded-3xl border border-dashed border-slate-300 bg-white text-center space-y-4 dark:bg-slate-900 dark:border-slate-800">
            <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto dark:bg-indigo-950/50 dark:text-indigo-400">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">No Verified Skills Yet</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Build objective proof of your technical expertise by taking a SkillProof assessment and submitting real project proof.
              </p>
            </div>
            {profile.isOwner && (
              <Link href="/dashboard/assessments">
                <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs mt-2">
                  Start Assessment <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </Link>
            )}
          </div>
        ) : (
          /* STATE A: VERIFIED SKILLS GRID */
          <div className="space-y-4">
            {profile.verifiedSkills.map((skill) => {
              const isExpanded = expandedSkill === skill.name;

              return (
                <div
                  key={skill.name}
                  className="rounded-3xl border border-slate-200/90 bg-white shadow-xs transition-all overflow-hidden dark:border-slate-800 dark:bg-slate-900"
                >
                  {/* Skill Summary Row */}
                  <div
                    onClick={() => setExpandedSkill(isExpanded ? null : skill.name)}
                    className="p-6 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="verified" className="text-[10px] font-bold px-2 py-0.5 uppercase tracking-wide">
                          VERIFIED
                        </Badge>
                        <span className="text-xs font-mono text-slate-400">{skill.category}</span>
                      </div>

                      <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                        {skill.name}
                      </h3>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Verified by SkillProof &bull; {formatDate(skill.verifiedAt)}
                      </p>
                    </div>

                    {/* Score Summary KPI Pills */}
                    <div className="flex items-center gap-3">
                      <div className="px-4 py-2 rounded-2xl bg-indigo-50/80 border border-indigo-100 text-center dark:bg-indigo-950/40 dark:border-indigo-900/50">
                        <span className="text-[9px] uppercase font-bold text-indigo-600 dark:text-indigo-400 block">MCQ</span>
                        <span className="text-sm font-extrabold font-mono text-indigo-700 dark:text-indigo-300">
                          {skill.mcqScore}%
                        </span>
                      </div>

                      <div className="px-4 py-2 rounded-2xl bg-emerald-50/80 border border-emerald-100 text-center dark:bg-emerald-950/40 dark:border-emerald-900/50">
                        <span className="text-[9px] uppercase font-bold text-emerald-600 dark:text-emerald-400 block">Project</span>
                        <span className="text-sm font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                          {skill.projectScore}%
                        </span>
                      </div>

                      <div className="px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-center dark:bg-slate-800 shrink-0">
                        <span className="text-[9px] uppercase font-bold text-slate-400 block">Final Score</span>
                        <span className="text-base font-extrabold font-mono text-white">
                          {skill.finalScore}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3 & 4. EXPANDABLE VERIFICATION BREAKDOWN & PROJECT PROOF */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 p-6 sm:p-8 bg-slate-50/50 space-y-6 dark:border-slate-800 dark:bg-slate-950/40">
                      {/* Formula & Breakdown visual */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <BarChart2 className="h-4 w-4 text-indigo-600" /> Objective Scoring Breakdown (60% MCQ + 40% Project Proof)
                        </h4>

                        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 space-y-3 dark:bg-slate-900 dark:border-slate-800">
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                              <span>MCQ Benchmark Score (60% weight)</span>
                              <span className="font-mono font-bold">{skill.mcqScore}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${skill.mcqScore}%` }} />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                              <span>Project Proof Evaluation Score (40% weight)</span>
                              <span className="font-mono font-bold">{skill.projectScore}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${skill.projectScore}%` }} />
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400 italic pt-1">
                            * SkillProof rule: Passing the objective MCQ alone does not grant skill verification. Both MCQ benchmark and real project evidence must pass.
                          </p>
                        </div>
                      </div>

                      {/* Public Project Proof Details */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <FolderGit2 className="h-4 w-4 text-indigo-600" /> Submitted Project Evidence
                        </h4>

                        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 space-y-3 dark:bg-slate-900 dark:border-slate-800">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {skill.evidenceType.replace("_", " ")}
                              </span>
                              <h5 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
                                {skill.projectTitle}
                              </h5>
                            </div>

                            {skill.projectUrl && skill.projectUrl.startsWith("https://") && (
                              <a
                                href={skill.projectUrl}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 shrink-0"
                              >
                                View Project Link <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {skill.projectDescription}
                          </p>
                        </div>
                      </div>

                      {/* 5. REUSABLE TRUST / VERIFICATION CARD */}
                      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-950 text-white space-y-4 shadow-md">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="h-5 w-5 text-emerald-400" />
                            <span className="text-xs font-extrabold tracking-widest uppercase text-slate-300">SKILLPROOF VERIFIED RECORD</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">{formatDate(skill.verifiedAt)}</span>
                        </div>

                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="text-lg font-bold">{skill.name}</h4>
                            <p className="text-xs text-slate-400">{skill.category}</p>
                          </div>

                          <div className="text-right">
                            <span className="text-[9px] uppercase font-bold text-slate-400 block">Verification Score</span>
                            <span className="text-2xl font-extrabold font-mono text-emerald-400">{skill.finalScore}%</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-4 text-xs text-slate-300 font-mono">
                            <span>MCQ: {skill.mcqScore}%</span>
                            <span>&bull;</span>
                            <span>Project Proof: {skill.projectScore}%</span>
                          </div>

                          {skill.certificateNumber && (
                            <Link
                              href={`/certificates/${skill.certificateNumber}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                            >
                              <Award className="h-3.5 w-3.5" /> View Public Certificate &rarr;
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 8. OWNER EDIT PROFILE MODAL */}
      {isEditOpen && profile.isOwner && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 space-y-5 border border-slate-200 shadow-xl dark:bg-slate-900 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Edit Proof Profile Settings
              </h3>
              <button onClick={() => setIsEditOpen(false)} className="text-xs font-bold text-slate-400 hover:text-slate-600">
                Cancel
              </button>
            </div>

            {saveError && (
              <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {saveError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <Input
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Username
                  </label>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Current: @{profile.username}
                  </span>
                </div>
                <Input
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  placeholder="username"
                  className="text-xs font-mono"
                  required
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Your username is used in your public SkillProof profile URL:{" "}
                  <span className="font-mono text-indigo-600 dark:text-indigo-400">
                    /proof/{editUsername.trim().toLowerCase() || profile.username}
                  </span>
                  . Only letters, numbers, and underscores (3–30 characters).
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Professional Headline
                </label>
                <Input
                  placeholder="e.g. Senior Full-Stack Engineer"
                  value={editHeadline}
                  onChange={(e) => setEditHeadline(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bio / Summary
                </label>
                <textarea
                  placeholder="Brief overview of your technical focus and expertise..."
                  value={editBio}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setEditBio(e.target.value)}
                  className="w-full min-h-[80px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-hidden dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 font-sans"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200 dark:bg-slate-950 dark:border-slate-800">
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">Public Proof Profile</span>
                  <span className="text-[10px] text-slate-500 block">Allow anyone to view your verified skills</span>
                </div>

                <input
                  type="checkbox"
                  checked={editIsPublic}
                  onChange={(e) => setEditIsPublic(e.target.checked)}
                  className="h-4 w-4 rounded-md text-indigo-600 accent-indigo-600 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  size="sm"
                  disabled={isSaving}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-5"
                >
                  {isSaving ? "Saving..." : "Save Settings"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
