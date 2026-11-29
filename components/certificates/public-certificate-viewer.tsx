"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileQuestion,
  ExternalLink,
  Copy,
  Check,
  Share2,
  Calendar,
  Layers,
  FolderGit2,
  FileCheck2,
  ArrowRight,
  Sparkles,
  Award,
  Lock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PublicCertificateResult, PublicCertificateDTO } from "@/types/database";

interface PublicCertificateViewerProps {
  initialResult: PublicCertificateResult;
  certificateNumber: string;
}

export function PublicCertificateViewer({
  initialResult,
  certificateNumber,
}: PublicCertificateViewerProps) {
  const [copied, setCopied] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);

  const cert = initialResult.certificate;
  const status = initialResult.status;

  const handleCopyLink = async () => {
    try {
      if (typeof window !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      console.error("Failed to copy link:", err);
    }
  };

  const handleShare = async () => {
    try {
      if (typeof window !== "undefined" && navigator.share && cert) {
        await navigator.share({
          title: `SkillProof Verified: ${cert.skillName}`,
          text: `Verified SkillProof Credential for ${cert.recipientName} in ${cert.skillName} (Score: ${cert.finalScore}%) - Certificate ${cert.certificateNumber}`,
          url: window.location.href,
        });
        setShareSuccess(true);
        setTimeout(() => setShareSuccess(false), 2000);
      } else {
        await handleCopyLink();
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        await handleCopyLink();
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Global Navigation Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-700 to-rose-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                SKILL<span className="text-indigo-600 dark:text-indigo-400">PROOF</span>
              </span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-700 pl-2">
                Public Verification Registry
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="primary" size="sm" className="h-9 text-xs font-semibold gap-1.5 shadow-sm">
                <span>Create Your SkillProof</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* State 1: Certificate Not Found */}
        {status === "not_found" && (
          <div className="max-w-lg mx-auto text-center py-12 px-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center ring-8 ring-amber-50/50 dark:ring-amber-950/30">
              <FileQuestion className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                Certificate Not Found
              </h1>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1">
                ID: {certificateNumber}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
                This certificate number could not be verified in the official SkillProof registry. Please ensure the verification URL is complete and accurate.
              </p>
            </div>
            <div className="pt-2 flex justify-center gap-3">
              <Link href="/">
                <Button variant="outline" size="sm" className="text-xs">
                  Return to SkillProof Home
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* State 2: Database / System Error */}
        {status === "error" && (
          <div className="max-w-lg mx-auto text-center py-12 px-6 bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-sm space-y-5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center ring-8 ring-rose-50/50 dark:ring-rose-950/30">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                Verification Service Unavailable
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                {initialResult.error || "Unable to complete certificate verification at this time."}
              </p>
            </div>
            <div className="pt-2 flex justify-center">
              <Link href="/">
                <Button variant="outline" size="sm" className="text-xs">
                  Go to Home
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* State 3: Revoked Certificate */}
        {status === "revoked" && cert && (
          <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-md overflow-hidden space-y-6">
            <div className="bg-rose-50 dark:bg-rose-950/60 p-6 border-b border-rose-200 dark:border-rose-900/60 flex items-start gap-4">
              <div className="h-10 w-10 rounded-xl bg-rose-100 dark:bg-rose-900/80 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-rose-900 dark:text-rose-100">
                  Certificate Revoked
                </h1>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                  This SkillProof certificate is no longer valid or has been revoked by the issuer.
                </p>
                <p className="text-xs font-mono text-rose-800 dark:text-rose-200 font-semibold mt-2">
                  Certificate ID: {cert.certificateNumber}
                </p>
              </div>
            </div>

            <div className="p-6 space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <p>
                Credential record for <strong>{cert.skillName}</strong> ({cert.category}) was originally issued on{" "}
                {new Date(cert.issueDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}.
              </p>
              <div className="pt-4 flex justify-between items-center border-t border-slate-100 dark:border-slate-800">
                <Link href="/">
                  <Button variant="outline" size="sm" className="text-xs">
                    Return to Homepage
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* State 4: Valid Certificate Showcase */}
        {status === "valid" && cert && (
          <div className="space-y-8">
            {/* Top Verification Status Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 px-5 py-3.5 rounded-xl text-emerald-900 dark:text-emerald-200 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/80 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    Official Verification Result
                  </p>
                  <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                    Authentic and Verified SkillProof Credential
                  </p>
                </div>
              </div>

              {/* Copy & Share Quick Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyLink}
                  className="h-8 text-xs font-medium bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-950/60"
                >
                  {copied ? (
                    <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <Check className="h-3.5 w-3.5" />
                      Link Copied
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </span>
                  )}
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShare}
                  className="h-8 text-xs font-medium bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-950/60"
                >
                  {shareSuccess ? (
                    <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <Check className="h-3.5 w-3.5" />
                      Shared
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </span>
                  )}
                </Button>
              </div>
            </div>

            {/* Main Certificate Frame */}
            <div className="relative bg-white dark:bg-slate-900 rounded-2xl border-2 border-indigo-100 dark:border-indigo-900/50 shadow-xl overflow-hidden p-6 sm:p-10 space-y-8">
              {/* Subtle Background Watermark Shield */}
              <div className="absolute right-0 top-0 translate-x-1/4 -translate-y-1/4 pointer-events-none opacity-[0.03] dark:opacity-[0.05]">
                <ShieldCheck className="w-96 h-96 text-indigo-900 dark:text-indigo-100" />
              </div>

              {/* Certificate Top Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    SKILLPROOF VERIFIED
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    Evidence-Backed Engineering Credential
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 block">
                    Certificate Number
                  </span>
                  <span className="text-sm sm:text-base font-mono font-bold text-indigo-600 dark:text-indigo-400 tracking-wider">
                    {cert.certificateNumber}
                  </span>
                </div>
              </div>

              {/* Certificate Recipient & Skill Body */}
              <div className="text-center space-y-3 py-4">
                <p className="text-xs uppercase tracking-widest font-semibold text-slate-400 dark:text-slate-500">
                  This certifies that
                </p>
                <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                  {cert.recipientName}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed pt-1">
                  has demonstrated rigorous technical competency and practical evidence verification in
                </p>
                <div className="pt-2 inline-flex flex-col items-center">
                  <span className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 tracking-tight">
                    {cert.skillName}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 bg-slate-100 dark:bg-slate-800 px-3 py-0.5 rounded-full">
                    {cert.category}
                  </span>
                </div>
              </div>

              {/* Verification Breakdown Matrix */}
              <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <span className="font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    60/40 Verification Score Breakdown
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                    Final Score = (60% × MCQ) + (40% × Project Proof)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* MCQ Score Card */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200/80 dark:border-slate-800 text-center shadow-xs">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      MCQ Benchmark (60%)
                    </p>
                    <p className="text-2xl font-bold text-slate-800 dark:text-slate-200 mt-1">
                      {cert.mcqScore}%
                    </p>
                    <p className="text-[10px] text-slate-400 mt-1">Objective evaluation</p>
                  </div>

                  {/* Project Proof Score Card */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200/80 dark:border-slate-800 text-center shadow-xs">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Project Proof (40%)
                    </p>
                    <p className="text-2xl font-bold text-slate-800 dark:text-slate-200 mt-1">
                      {cert.projectScore}%
                    </p>
                    <p className="text-[10px] text-slate-400 mt-1">AI-verified code artifact</p>
                  </div>

                  {/* Final Score Card */}
                  <div className="bg-indigo-50/80 dark:bg-indigo-950/60 p-4 rounded-lg border border-indigo-200 dark:border-indigo-800 text-center shadow-xs">
                    <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
                      Final Verification Score
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
                      {cert.finalScore}%
                    </p>
                    <p className="text-[10px] text-indigo-600/80 dark:text-indigo-400/80 mt-0.5 font-medium">
                      Exceeds Verification Threshold
                    </p>
                  </div>
                </div>
              </div>

              {/* Verified Project Evidence Section (if present) */}
              {cert.projectTitle && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 bg-white dark:bg-slate-900/60">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FolderGit2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                        Verified Project Evidence Artifact
                      </h3>
                    </div>
                    {cert.evidenceType && (
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {cert.evidenceType.replace("_", " ")}
                      </Badge>
                    )}
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {cert.projectTitle}
                    </h4>
                    {cert.projectDescription && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        {cert.projectDescription}
                      </p>
                    )}
                  </div>

                  {cert.projectUrl && (
                    <div className="pt-2">
                      <a
                        href={cert.projectUrl}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 underline underline-offset-4"
                      >
                        <span>Inspect Public Project Evidence</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Certificate Bottom Guarantee & Timestamp */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  <span>
                    Issued:{" "}
                    <strong className="text-slate-700 dark:text-slate-300 font-semibold">
                      {new Date(cert.issueDate).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Status: VALID &amp; Tamper-Evident</span>
                </div>
              </div>
            </div>

            {/* Bottom Callout: Create Your SkillProof */}
            <div className="rounded-2xl bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 p-6 sm:p-8 text-white flex flex-col sm:flex-row items-center justify-between gap-6 shadow-lg">
              <div className="space-y-1.5 text-center sm:text-left">
                <h3 className="text-lg font-bold">Earn your own evidence-backed certificate</h3>
                <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                  SkillProof provides deterministic benchmark assessments and practical project verification to prove your real software engineering skills.
                </p>
              </div>
              <Link href="/" className="shrink-0">
                <Button variant="primary" size="md" className="gap-2 bg-white text-indigo-900 hover:bg-slate-100 font-bold shadow-md">
                  <span>Start Free Verification</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* Public Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© {new Date().getFullYear()} SkillProof. Verifiable Skills Registry.</p>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
              Platform
            </Link>
            <Link href="/dashboard" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
