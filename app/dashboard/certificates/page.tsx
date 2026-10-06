"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Award,
  ShieldCheck,
  CheckCircle2,
  FileKey2,
  RefreshCw,
  Search,
  Filter,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Layers,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CertificateCard } from "@/components/certificates/certificate-card";
import { CertificateDetailsModal } from "@/components/certificates/certificate-details-modal";
import { getUserCertificates } from "@/lib/actions/certificates";
import { UserCertificateDTO } from "@/types/database";

export default function CertificatesPage() {
  const [certificates, setCertificates] = useState<UserCertificateDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCertificate, setSelectedCertificate] = useState<UserCertificateDTO | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Categories");

  const loadCertificates = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getUserCertificates();
      if (!res.success) {
        setError(res.error || "Failed to load certificates.");
        setCertificates([]);
      } else {
        setCertificates(res.data || []);
      }
    } catch (err: any) {
      console.error("[CertificatesPage] Error:", err);
      setError(err?.message || "An unexpected error occurred while loading certificates.");
      setCertificates([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCertificates();
  }, [loadCertificates]);

  const handleOpenDetails = (cert: UserCertificateDTO) => {
    setSelectedCertificate(cert);
    setIsDetailsOpen(true);
  };

  const handleCloseDetails = () => {
    setIsDetailsOpen(false);
    setSelectedCertificate(null);
  };

  // Derive categories for filtering
  const categories = useMemo(() => {
    const set = new Set<string>();
    certificates.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return ["All Categories", ...Array.from(set).sort()];
  }, [certificates]);

  // Filtered certificates
  const filteredCertificates = useMemo(() => {
    return certificates.filter((cert) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        cert.skillName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        cert.certificateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (cert.projectTitle && cert.projectTitle.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCategory =
        selectedCategory === "All Categories" || cert.category === selectedCategory;

      return matchesSearch && matchesCategory;
    });
  }, [certificates, searchQuery, selectedCategory]);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Certificates & Credentials"
        description="View and share your evidence-backed certificates and shareable verification records."
      >
        <div className="flex items-center gap-2">
          {certificates.length > 0 && (
            <Badge variant="outline" className="text-xs bg-indigo-50/50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800">
              {certificates.length} Verified Credential{certificates.length !== 1 ? "s" : ""}
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={loadCertificates}
            disabled={isLoading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/80 dark:border-rose-900/60 dark:bg-rose-950/40 flex items-start justify-between gap-3 text-sm text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to load certificates</p>
              <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">{error}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadCertificates}
            className="text-xs h-8 border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/50"
          >
            Try Again
          </Button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-72 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="flex justify-between items-center">
                <div className="h-5 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
                <div className="h-5 w-14 bg-slate-200 dark:bg-slate-700 rounded" />
              </div>
              <div className="h-6 w-3/4 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-700 rounded" />
              <div className="h-16 bg-slate-200/60 dark:bg-slate-700/50 rounded-lg" />
              <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded mt-auto" />
            </div>
          ))}
        </div>
      )}

      {/* Loaded Content */}
      {!isLoading && !error && (
        <>
          {certificates.length === 0 ? (
            /* Professional Empty State */
            <EmptyState
              icon={<Award className="h-7 w-7" />}
              badge="Credentials Registry"
              title="No certificates issued yet"
              description="Complete a SkillProof verification to earn your first verified certificate. Each certificate is backed by benchmark assessment and practical project evidence."
              actionLabel="Prove a Skill"
              actionHref="/dashboard/assessments"
              secondaryActionLabel="View Skills Matrix"
              secondaryActionHref="/dashboard/skills"
              whyItMatters="A SkillProof certificate gives recruiters and collaborators a direct link to inspect the skills, evidence, and assessments behind your claim — not just the result."
            />
          ) : (
            <div className="space-y-6">
              {/* Search & Category Filter Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
                {/* Search */}
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="Search by skill name, project, or certificate ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                {/* Category Pills */}
                {categories.length > 2 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                          selectedCategory === cat
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Zero Filtered Results */}
              {filteredCertificates.length === 0 ? (
                <div className="p-12 text-center bg-slate-50/50 dark:bg-slate-900/30 rounded-xl border border-slate-200/80 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    No matching certificates found
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Try adjusting your search query or category filter.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("All Categories");
                    }}
                    className="mt-3 text-xs text-indigo-600 dark:text-indigo-400"
                  >
                    Clear Filters
                  </Button>
                </div>
              ) : (
                /* Certificates Grid */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredCertificates.map((cert) => (
                    <CertificateCard
                      key={cert.id}
                      certificate={cert}
                      onViewDetails={handleOpenDetails}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Verification Standard Information Card */}
      <Card className="border-slate-200 dark:border-slate-800 bg-gradient-to-b from-white to-slate-50/50 dark:from-slate-900 dark:to-slate-900/80">
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <CardTitle className="text-base">SkillProof Certificate Standards</CardTitle>
          </div>
          <CardDescription className="text-xs">
            How SkillProof generates verifiable, evidence-linked skill certificates.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <p>
              <strong className="text-slate-800 dark:text-slate-200">Unique Verification ID:</strong>{" "}
              Each certificate is assigned a unique verification ID (e.g. <code className="font-mono text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-1 rounded">SP-XXXX-XXXXXXXX</code>) that anyone can use to look up and confirm the record.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <p>
              <strong className="text-slate-800 dark:text-slate-200">Evidence Traceability:</strong>{" "}
              Anyone viewing your certificate can inspect the underlying evidence artifacts — repositories, deployments, and assessments — that supported the verification decision.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <p>
              <strong className="text-slate-800 dark:text-slate-200">Shareable Records:</strong>{" "}
              Share your verification record via a public URL on GitHub profiles, LinkedIn credentials, resumes, or personal portfolios.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <FileKey2 className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
            <p>
              <strong className="text-slate-800 dark:text-slate-200">Verification Key System:</strong>{" "}
              Each certificate includes a verification key that can be used at any time to confirm the record is authentic and unmodified.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Details Modal */}
      <CertificateDetailsModal
        isOpen={isDetailsOpen}
        onClose={handleCloseDetails}
        certificate={selectedCertificate}
      />
    </div>
  );
}
