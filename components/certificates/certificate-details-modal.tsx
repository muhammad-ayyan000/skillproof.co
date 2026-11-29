"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Award,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  Share2,
  Calendar,
  Layers,
  FolderGit2,
  FileCheck2,
  QrCode,
  CheckCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { UserCertificateDTO } from "@/types/database";

interface CertificateDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  certificate: UserCertificateDTO | null;
}

export function CertificateDetailsModal({
  isOpen,
  onClose,
  certificate,
}: CertificateDetailsModalProps) {
  const [copied, setCopied] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  if (!isOpen || !certificate) return null;

  const verificationPath = `/certificates/${certificate.certificateNumber}`;
  const verificationUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${verificationPath}`
      : verificationPath;

  const handleCopyLink = async () => {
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

  const handleShare = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `SkillProof Verified: ${certificate.skillName}`,
          text: `Verified SkillProof Credential for ${certificate.skillName} (Score: ${certificate.finalScore}%) - Certificate ID ${certificate.certificateNumber}`,
          url: verificationUrl,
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

  const formattedDate = new Date(certificate.issueDate).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span className="font-semibold text-sm text-slate-800 dark:text-slate-200">
              Verified Credential Details
            </span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Certificate Main Showcase Frame */}
          <div className="relative rounded-xl border-2 border-indigo-100 dark:border-indigo-900/40 bg-gradient-to-br from-indigo-50/40 via-white to-slate-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/20 p-6 space-y-5 shadow-sm">
            {/* Top Badge & ID Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-emerald-100/90 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                SKILLPROOF VERIFIED
              </span>

              <Badge
                variant="outline"
                className="font-mono text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800"
              >
                {certificate.certificateNumber}
              </Badge>
            </div>

            {/* Recipient & Skill Title */}
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                This certifies that
              </p>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                {certificate.recipientName || "Verified Engineer"}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                has successfully passed rigorous benchmark assessment and practical project proof verification in
              </p>
              <div className="pt-2">
                <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
                  {certificate.skillName}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 ml-2 font-medium">
                  ({certificate.category})
                </span>
              </div>
            </div>

            {/* Verification Breakdown Section */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Verification Breakdown
                </span>
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  60% MCQ Benchmark + 40% Project Proof
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-center">
                  <p className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">
                    MCQ Score (60%)
                  </p>
                  <p className="text-lg font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {certificate.mcqScore}%
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-center">
                  <p className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">
                    Project Score (40%)
                  </p>
                  <p className="text-lg font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {certificate.projectScore}%
                  </p>
                </div>

                <div className="bg-indigo-50 dark:bg-indigo-950/50 p-3 rounded-lg border border-indigo-200 dark:border-indigo-800 text-center">
                  <p className="text-[10px] uppercase font-semibold text-indigo-700 dark:text-indigo-300">
                    Final Score
                  </p>
                  <p className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
                    {certificate.finalScore}%
                  </p>
                </div>
              </div>
            </div>

            {/* Metadata Footer: Date & Validity */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>Issue Date: {formattedDate}</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{certificate.isValid ? "Valid & Tamper-Evident" : "Revoked"}</span>
              </div>
            </div>
          </div>

          {/* Project Evidence Section */}
          {certificate.projectTitle && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/30">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <FolderGit2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Verified Project Evidence
                </h4>
                {certificate.evidenceType && (
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {certificate.evidenceType.replace("_", " ")}
                  </Badge>
                )}
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {certificate.projectTitle}
                </p>
                {certificate.projectDescription && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {certificate.projectDescription}
                  </p>
                )}
              </div>

              {certificate.projectUrl && (
                <div className="pt-1">
                  <a
                    href={certificate.projectUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <span>View Project Artifact</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Public Verification Link Bar */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Public Verification Link
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 truncate select-all">
                {verificationUrl}
              </div>
              <Button
                size="sm"
                onClick={handleCopyLink}
                className="h-9 px-3 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium shrink-0"
              >
                {copied ? (
                  <span className="flex items-center gap-1.5">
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
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleShare}
            className="text-xs flex items-center gap-1.5 border-slate-200 dark:border-slate-700"
          >
            {shareSuccess ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Shared!
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Share Credential
              </>
            )}
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={onClose}
            className="text-xs px-5"
          >
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
