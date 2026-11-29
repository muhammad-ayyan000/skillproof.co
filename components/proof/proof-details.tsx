"use client";

import * as React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ShieldX,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Award,
  FolderGit2,
  BrainCircuit,
  FileText,
  UserCheck,
  ArrowLeft,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Lock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SkillVerificationEvidenceDTO, SkillVerificationTimelineItem } from "@/types/database";

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function scoreColor(score: number | null) {
  if (score === null) return "text-slate-400";
  if (score >= 80) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 60) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

function scoreBarColor(score: number | null) {
  if (score === null) return "bg-slate-200 dark:bg-slate-700";
  if (score >= 80) return "bg-emerald-500";
  if (score >= 60) return "bg-amber-500";
  return "bg-red-500";
}

// ─── Score Ring ─────────────────────────────────────────────────────────────

function ScoreRing({ score }: { score: number | null }) {
  const pct = score ?? 0;
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;

  const ringColor =
    pct >= 80
      ? "#10b981"
      : pct >= 60
      ? "#f59e0b"
      : "#ef4444";

  return (
    <div className="relative flex items-center justify-center w-20 h-20 shrink-0">
      <svg width="80" height="80" className="-rotate-90">
        <circle
          cx="40" cy="40" r={r}
          fill="none" stroke="#e2e8f0" strokeWidth="6"
          className="dark:stroke-slate-700"
        />
        <circle
          cx="40" cy="40" r={r}
          fill="none" stroke={ringColor} strokeWidth="6"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          className="transition-all duration-700"
        />
      </svg>
      <span className={`absolute text-lg font-bold tabular-nums ${scoreColor(score)}`}>
        {score !== null ? `${score}%` : "—"}
      </span>
    </div>
  );
}

// ─── Section Card ────────────────────────────────────────────────────────────

function SectionCard({
  icon,
  iconBg,
  title,
  badge,
  children,
  collapsible = false,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  collapsible?: boolean;
}) {
  const [open, setOpen] = React.useState(true);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-950 dark:border-slate-800 overflow-hidden">
      <div
        className={`flex items-center gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/80 ${
          collapsible
            ? "cursor-pointer select-none hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors"
            : ""
        }`}
        onClick={collapsible ? () => setOpen((o) => !o) : undefined}
      >
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
          {icon}
        </div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex-1">{title}</h3>
        {badge && <div>{badge}</div>}
        {collapsible && (
          <button className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        )}
      </div>
      {open && <div className="px-5 py-4">{children}</div>}
    </div>
  );
}

// ─── Data Row ────────────────────────────────────────────────────────────────

function DataRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800/60 last:border-0">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <span
        className={`text-xs text-slate-900 dark:text-slate-100 text-right ${
          mono ? "font-mono" : "font-medium"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

// ─── Timeline ───────────────────────────────────────────────────────────────

const EVENT_ICONS: Record<string, React.ReactNode> = {
  identity_verified: <UserCheck className="h-3.5 w-3.5" />,
  assessment_started: <Clock className="h-3.5 w-3.5" />,
  assessment_completed: <BrainCircuit className="h-3.5 w-3.5" />,
  assessment_passed: <CheckCircle2 className="h-3.5 w-3.5" />,
  assessment_failed: <XCircle className="h-3.5 w-3.5" />,
  project_proof_submitted: <FolderGit2 className="h-3.5 w-3.5" />,
  project_evaluated: <BrainCircuit className="h-3.5 w-3.5" />,
  skill_verified: <ShieldCheck className="h-3.5 w-3.5" />,
  certificate_issued: <Award className="h-3.5 w-3.5" />,
};

const EVENT_COLORS: Record<string, string> = {
  identity_verified:
    "bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400 border-sky-200 dark:border-sky-900/60",
  assessment_started:
    "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700",
  assessment_completed:
    "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/60",
  assessment_passed:
    "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60",
  assessment_failed:
    "bg-red-50 text-red-500 dark:bg-red-950/50 dark:text-red-400 border-red-200 dark:border-red-900/60",
  project_proof_submitted:
    "bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400 border-violet-200 dark:border-violet-900/60",
  project_evaluated:
    "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/60",
  skill_verified:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800/60",
  certificate_issued:
    "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400 border-amber-200 dark:border-amber-900/60",
};

function TimelineEvent({
  item,
  isLast,
}: {
  item: SkillVerificationTimelineItem;
  isLast: boolean;
}) {
  const icon = EVENT_ICONS[item.eventType] ?? <FileText className="h-3.5 w-3.5" />;
  const colorClass =
    EVENT_COLORS[item.eventType] ??
    "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700";

  return (
    <div className="flex gap-3.5">
      {/* Dot + connector line */}
      <div className="flex flex-col items-center">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${colorClass}`}
        >
          {icon}
        </div>
        {!isLast && (
          <div className="w-px flex-1 bg-slate-200 dark:bg-slate-800 mt-1" />
        )}
      </div>

      {/* Content */}
      <div className="pb-5 min-w-0">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{item.label}</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
          {item.description}
        </p>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 font-mono">
          {formatDateTime(item.timestamp)}
        </p>
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

interface ProofDetailsProps {
  evidence: SkillVerificationEvidenceDTO;
}

export function ProofDetails({ evidence }: ProofDetailsProps) {
  const {
    skillName,
    category,
    skillStatus,
    verifiedAt,
    finalScore,
    integrityStatus,
    integrityWarnings,
    identity,
    assessment,
    projectProof,
    evaluation,
    certificate,
    timeline,
  } = evidence;

  const isVerified = skillStatus === "verified";
  const hasIntegrityIssue = integrityStatus === "INTEGRITY_REVIEW_REQUIRED";

  const statusVariantMap: Record<string, "verified" | "supported" | "pending" | "unverified"> = {
    verified: "verified",
    supported: "supported",
    pending: "pending",
    unverified: "unverified",
  };
  const statusVariant = statusVariantMap[skillStatus] ?? "unverified";

  return (
    <div className="space-y-6">
      {/* ── Hero Header ── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-950 dark:border-slate-800 p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant={statusVariant} className="text-[11px]">
                {skillStatus.charAt(0).toUpperCase() + skillStatus.slice(1)}
              </Badge>
              <span className="text-[11px] text-slate-400 font-mono px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                {category}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {skillName}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isVerified
                ? `Formally verified on ${formatDate(verifiedAt)}`
                : "Verification in progress — complete the assessment to receive full verification."}
            </p>
          </div>

          <ScoreRing score={finalScore} />
        </div>

        {/* Status pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
              identity.verified
                ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900/60"
                : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
            }`}
          >
            {identity.verified ? (
              <UserCheck className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            Identity {identity.verified ? "Verified" : "Not Verified"}
          </span>

          {assessment && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
                assessment.status === "passed"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60"
                  : assessment.status === "failed"
                  ? "bg-red-50 text-red-600 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/60"
                  : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60"
              }`}
            >
              <BrainCircuit className="h-3.5 w-3.5" />
              Assessment{" "}
              {assessment.status === "passed"
                ? "Passed"
                : assessment.status === "failed"
                ? "Failed"
                : "In Progress"}
            </span>
          )}

          {certificate?.issued && (
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60">
              <Award className="h-3.5 w-3.5" />
              Certificate Issued
            </span>
          )}
        </div>
      </div>

      {/* ── Integrity Warning ── */}
      {hasIntegrityIssue && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800/60 p-4 flex gap-3">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Integrity Review Required
            </p>
            <ul className="mt-1 space-y-0.5">
              {integrityWarnings.map((w, i) => (
                <li key={i} className="text-xs text-amber-700 dark:text-amber-400">
                  {w}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* ── Evidence Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Identity */}
        <SectionCard
          icon={<UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
          iconBg="bg-sky-50 dark:bg-sky-950/40"
          title="Identity Verification"
          badge={
            <Badge variant={identity.verified ? "success" : "unverified"} className="text-[10px]">
              {identity.verified ? "Verified" : "Not Verified"}
            </Badge>
          }
        >
          <DataRow label="Provider" value={identity.provider} />
          <DataRow
            label="Status"
            value={
              <span
                className={
                  identity.status === "verified"
                    ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                    : identity.status === "pending"
                    ? "text-amber-600 dark:text-amber-400"
                    : identity.status === "rejected"
                    ? "text-red-600 dark:text-red-400"
                    : "text-slate-500"
                }
              >
                {identity.status.charAt(0).toUpperCase() +
                  identity.status.slice(1).replace("_", " ")}
              </span>
            }
          />
          <DataRow label="Verified At" value={formatDate(identity.verifiedAt)} />
        </SectionCard>

        {/* Assessment */}
        <SectionCard
          icon={<BrainCircuit className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
          iconBg="bg-indigo-50 dark:bg-indigo-950/40"
          title="Assessment"
          badge={
            assessment ? (
              <Badge
                variant={
                  assessment.status === "passed"
                    ? "verified"
                    : assessment.status === "failed"
                    ? "unverified"
                    : "pending"
                }
                className="text-[10px]"
              >
                {assessment.status ?? "Pending"}
              </Badge>
            ) : undefined
          }
        >
          {!assessment ? (
            <p className="text-xs text-slate-400 italic">No assessment attempt on record.</p>
          ) : (
            <>
              <DataRow label="Attempt ID" value={assessment.attemptId ?? "—"} mono />
              <DataRow label="Started" value={formatDateTime(assessment.startedAt)} />
              <DataRow label="Completed" value={formatDateTime(assessment.completedAt)} />
              <DataRow
                label="MCQ Score"
                value={
                  assessment.mcqScore !== null ? (
                    <span className={scoreColor(assessment.mcqScore)}>
                      {assessment.mcqScore}%
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <DataRow
                label="Critical Gate"
                value={
                  assessment.criticalPassed !== null ? (
                    assessment.criticalPassed ? (
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Passed
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-red-600 dark:text-red-400">
                        <XCircle className="h-3.5 w-3.5" /> Failed
                      </span>
                    )
                  ) : (
                    "—"
                  )
                }
              />
            </>
          )}
        </SectionCard>

        {/* Project Proof */}
        <SectionCard
          icon={<FolderGit2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />}
          iconBg="bg-violet-50 dark:bg-violet-950/40"
          title="Project Proof"
          badge={
            projectProof?.submitted ? (
              <Badge variant="success" className="text-[10px]">
                Submitted
              </Badge>
            ) : (
              <Badge variant="unverified" className="text-[10px]">
                Not Submitted
              </Badge>
            )
          }
        >
          {!projectProof?.submitted ? (
            <p className="text-xs text-slate-400 italic">No project proof submitted.</p>
          ) : (
            <>
              <DataRow label="Project Title" value={projectProof.projectTitle ?? "—"} />
              <DataRow label="Evidence Type" value={projectProof.evidenceType ?? "—"} />
              <DataRow label="Submitted At" value={formatDate(projectProof.submittedAt)} />
              {projectProof.projectUrl && (
                <div className="pt-2">
                  <a
                    href={projectProof.projectUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    View Project
                  </a>
                </div>
              )}
            </>
          )}
        </SectionCard>

        {/* AI Evaluation */}
        <SectionCard
          icon={<BrainCircuit className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
          iconBg="bg-emerald-50 dark:bg-emerald-950/40"
          title="AI Evaluation"
          badge={
            evaluation && evaluation.status !== "none" ? (
              <Badge
                variant={
                  evaluation.status === "verified"
                    ? "verified"
                    : evaluation.status === "rejected" || evaluation.status === "failed_mcq"
                    ? "unverified"
                    : "pending"
                }
                className="text-[10px]"
              >
                {evaluation.status.replace(/_/g, " ")}
              </Badge>
            ) : undefined
          }
        >
          {!evaluation || evaluation.status === "none" ? (
            <p className="text-xs text-slate-400 italic">No AI evaluation on record.</p>
          ) : (
            <>
              <DataRow
                label="Final Score"
                value={
                  <span className={`font-bold text-sm ${scoreColor(evaluation.score)}`}>
                    {evaluation.score !== null ? `${evaluation.score}%` : "—"}
                  </span>
                }
              />
              <DataRow label="Evaluated At" value={formatDate(evaluation.evaluatedAt)} />
              {evaluation.confidence !== null && (
                <div className="pt-2 pb-1">
                  <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <span>AI Confidence</span>
                    <span>{evaluation.confidence}%</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-500 ${scoreBarColor(
                        evaluation.confidence
                      )}`}
                      style={{ width: `${evaluation.confidence}%` }}
                    />
                  </div>
                </div>
              )}
              {evaluation.skillRelevanceScore !== null && (
                <div className="pt-1 pb-1">
                  <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <span>Skill Relevance</span>
                    <span>{evaluation.skillRelevanceScore}%</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-500 ${scoreBarColor(
                        evaluation.skillRelevanceScore
                      )}`}
                      style={{ width: `${evaluation.skillRelevanceScore}%` }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </SectionCard>
      </div>

      {/* ── Certificate ── */}
      {certificate?.issued && (
        <SectionCard
          icon={<Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
          iconBg="bg-amber-50 dark:bg-amber-950/40"
          title="Certificate"
          badge={
            certificate.isValid ? (
              <Badge variant="success" className="text-[10px]">
                Valid
              </Badge>
            ) : (
              <Badge variant="warning" className="text-[10px]">
                Revoked
              </Badge>
            )
          }
        >
          <DataRow label="Certificate Number" value={certificate.certificateNumber ?? "—"} mono />
          <DataRow label="Issued On" value={formatDate(certificate.issuedAt)} />
          <DataRow
            label="Validity"
            value={
              certificate.isValid ? (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Active
                </span>
              ) : (
                <span className="flex items-center gap-1 text-red-600 dark:text-red-400">
                  <ShieldX className="h-3.5 w-3.5" /> Revoked
                </span>
              )
            }
          />
          {certificate.id && (
            <div className="mt-3">
              <Link
                href={`/certificates/${certificate.id}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                View Public Certificate
              </Link>
            </div>
          )}
        </SectionCard>
      )}

      {/* ── Timeline ── */}
      {timeline.length > 0 && (
        <SectionCard
          icon={<Clock className="h-4 w-4 text-slate-500 dark:text-slate-400" />}
          iconBg="bg-slate-100 dark:bg-slate-800"
          title="Verification Timeline"
          badge={
            <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-500 dark:text-slate-400">
              {timeline.length} event{timeline.length !== 1 ? "s" : ""}
            </span>
          }
          collapsible
        >
          <div className="pt-1">
            {timeline.map((item, i) => (
              <TimelineEvent
                key={`${item.eventType}-${i}`}
                item={item}
                isLast={i === timeline.length - 1}
              />
            ))}
          </div>
        </SectionCard>
      )}

      {/* ── Actions ── */}
      <div className="flex items-center gap-3 pt-2">
        <Link href="/dashboard/skills">
          <Button variant="outline" size="sm" className="gap-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Skills
          </Button>
        </Link>
        {certificate?.id && (
          <Link href={`/certificates/${certificate.id}`} target="_blank">
            <Button variant="subtle" size="sm" className="gap-1.5 text-xs">
              <Award className="h-3.5 w-3.5" />
              View Certificate
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}
