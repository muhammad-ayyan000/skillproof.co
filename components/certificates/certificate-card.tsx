"use client";

import React, { useState } from "react";
import {
  Award,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  Share2,
  Sparkles,
  Calendar,
  Layers,
  FolderGit2,
  FileCheck2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserCertificateDTO } from "@/types/database";

interface CertificateCardProps {
  certificate: UserCertificateDTO;
  onViewDetails: (certificate: UserCertificateDTO) => void;
}

export function CertificateCard({ certificate, onViewDetails }: CertificateCardProps) {
  const [copied, setCopied] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);

  const verificationPath = `/certificates/${certificate.certificateNumber}`;
  const verificationUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${verificationPath}`
      : verificationPath;

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(verificationUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      console.error("Failed to copy verification link:", err);
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `SkillProof Verified: ${certificate.skillName}`,
          text: `Verified SkillProof Credential for ${certificate.skillName} (Score: ${certificate.finalScore}%) - Certificate ${certificate.certificateNumber}`,
          url: verificationUrl,
        });
        setShareSuccess(true);
        setTimeout(() => setShareSuccess(false), 2000);
      } else {
        // Fallback to copying
        await handleCopyLink(e);
      }
    } catch (err: any) {
      // Ignore AbortError when user cancels the share dialog
      if (err?.name !== "AbortError") {
        await handleCopyLink(e);
      }
    }
  };

  const formattedDate = new Date(certificate.issueDate).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <div className="group relative bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-sm hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700/60 transition-all duration-200 flex flex-col justify-between overflow-hidden">
      {/* Top Accent Line */}
      <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-rose-500 to-amber-500" />

      <div className="p-5 space-y-4 flex-1">
        {/* Top Header: Badge & Status */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              SkillProof Verified
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded">
              {certificate.category}
            </span>
          </div>

          <Badge
            variant={certificate.isValid ? "outline" : "warning"}
            className={`text-[10px] font-medium uppercase tracking-wider ${
              certificate.isValid
                ? "bg-indigo-50/70 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60"
                : ""
            }`}
          >
            {certificate.isValid ? "Active" : "Revoked"}
          </Badge>
        </div>

        {/* Skill Title & Certificate ID */}
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
            {certificate.skillName}
          </h3>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
            <span className="text-slate-400 dark:text-slate-500 select-none">ID:</span>
            <span className="text-indigo-600 dark:text-indigo-400 font-semibold tracking-wide">
              {certificate.certificateNumber}
            </span>
          </p>
        </div>

        {/* Score Benchmark Cards */}
        <div className="grid grid-cols-3 gap-2 bg-slate-50/80 dark:bg-slate-800/50 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
          <div className="text-center">
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Verification
            </p>
            <p className="text-base font-extrabold text-indigo-600 dark:text-indigo-400">
              {certificate.finalScore}%
            </p>
          </div>
          <div className="text-center border-x border-slate-200/80 dark:border-slate-700/80">
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              MCQ (60%)
            </p>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              {certificate.mcqScore}%
            </p>
          </div>
          <div className="text-center">
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Proof (40%)
            </p>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              {certificate.projectScore}%
            </p>
          </div>
        </div>

        {/* Project Evidence Preview if Available */}
        {certificate.projectTitle && (
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/30 px-2.5 py-1.5 rounded border border-slate-200/60 dark:border-slate-700/60 truncate">
            <FolderGit2 className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
            <span className="truncate font-medium">{certificate.projectTitle}</span>
          </div>
        )}

        {/* Issue Date */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <span>Issued on {formattedDate}</span>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onViewDetails(certificate)}
          className="text-xs h-8 font-medium hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300 border-slate-200 dark:border-slate-700"
        >
          View Details
        </Button>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopyLink}
            className="h-8 px-2.5 text-xs text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
            title="Copy Public Verification Link"
          >
            {copied ? (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <Check className="h-3.5 w-3.5" />
                Copied
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </span>
            )}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleShare}
            className="h-8 px-2 text-xs text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
            title="Share Certificate"
          >
            {shareSuccess ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
