"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  BarChart2,
  BookOpen,
  FolderGit2,
  Clock,
  AlertTriangle,
  FileCode2,
  ExternalLink,
  Loader2,
  Send,
  Award,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  getAssessmentResult,
  submitProjectProof,
} from "@/lib/actions/assessments";
import {
  SanitizedAssessmentAttempt,
  AssessmentEvaluation,
  ProjectProofSubmission,
} from "@/types/database";

export default function AssessmentResultPage() {
  const params = useParams();
  const attemptId = params.attemptId as string;

  const [attempt, setAttempt] = React.useState<SanitizedAssessmentAttempt | null>(null);
  const [evaluation, setEvaluation] = React.useState<AssessmentEvaluation | null>(null);
  const [explanations, setExplanations] = React.useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [showReview, setShowReview] = React.useState(false);

  // Project Proof Form State
  const [projectTitle, setProjectTitle] = React.useState("");
  const [projectDescription, setProjectDescription] = React.useState("");
  const [projectUrl, setProjectUrl] = React.useState("");
  const [evidenceType, setEvidenceType] = React.useState<"github_repo" | "live_demo" | "code_sample" | "other">("github_repo");
  const [isSubmittingProof, setIsSubmittingProof] = React.useState(false);
  const [proofError, setProofError] = React.useState<string | null>(null);

  const loadResult = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getAssessmentResult(attemptId);
      if (res.error || !res.data) {
        setError(res.error || "Failed to load assessment result.");
      } else {
        setAttempt(res.data.attempt);
        setEvaluation(res.data.evaluation);
        setExplanations(res.data.explanations || {});

        // Pre-fill existing proof if previously submitted
        if (res.data.evaluation.project_proof) {
          const p = res.data.evaluation.project_proof;
          setProjectTitle(p.project_title || "");
          setProjectDescription(p.project_description || "");
          setProjectUrl(p.project_url || "");
          setEvidenceType(p.evidence_type || "github_repo");
        }
      }
    } catch {
      setError("Failed to retrieve assessment evaluation.");
    } finally {
      setIsLoading(false);
    }
  }, [attemptId]);

  React.useEffect(() => {
    loadResult();
  }, [loadResult]);

  const handleProjectProofSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProofError(null);

    if (!projectTitle.trim()) {
      setProofError("Please enter your project title.");
      return;
    }
    if (!projectDescription.trim() || projectDescription.trim().length < 10) {
      setProofError("Please provide a project description detailing your technical implementation (at least 10 characters).");
      return;
    }
    if (!projectUrl.trim()) {
      setProofError("Please enter a public repository or live project URL.");
      return;
    }

    setIsSubmittingProof(true);
    try {
      const proofPayload: ProjectProofSubmission = {
        project_title: projectTitle.trim(),
        project_description: projectDescription.trim(),
        project_url: projectUrl.trim(),
        evidence_type: evidenceType,
      };

      const res = await submitProjectProof(attemptId, proofPayload);
      if (res.error) {
        setProofError(res.error);
      } else if (res.data) {
        setEvaluation(res.data);
      }
    } catch (err) {
      setProofError(err instanceof Error ? err.message : "Failed to submit project proof.");
    } finally {
      setIsSubmittingProof(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <div className="h-10 w-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Calculating objective benchmark results…
        </p>
      </div>
    );
  }

  if (error || !attempt || !evaluation) {
    return (
      <div className="max-w-md mx-auto my-16 p-6 rounded-2xl border border-red-200 bg-white text-center space-y-4 dark:bg-slate-900 dark:border-red-900/50">
        <AlertTriangle className="h-10 w-10 text-red-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Result Not Found</h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">{error || "Could not retrieve assessment evaluation."}</p>
        <Link href="/dashboard/assessments">
          <Button variant="outline" size="sm" className="mt-2 text-xs">
            Return to Assessments Hub
          </Button>
        </Link>
      </div>
    );
  }

  const mcqPassed = evaluation.passed;
  const mcqScore = evaluation.score ?? 0;
  const decision = evaluation.verification_decision || (mcqPassed ? "pending_project" : "failed_mcq");
  const competencyScores = evaluation.competency_scores || {};
  const correctCount = evaluation.correct_count ?? 0;
  const totalQuestions = evaluation.total_questions ?? attempt.questions.length;
  const projectVerification = evaluation.project_verification;
  const finalScore = evaluation.final_verification_score ?? mcqScore;

  const isVerified = decision === "verified";
  const isPendingProject = decision === "pending_project";
  const isRejected = decision === "rejected";

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-16">
      {/* Top Banner Header */}
      <div
        className={`p-6 sm:p-8 rounded-3xl border text-center space-y-4 ${
          isVerified
            ? "border-emerald-200 bg-gradient-to-b from-emerald-50/60 to-white text-emerald-950 dark:border-emerald-900/50 dark:from-emerald-950/30 dark:to-slate-950 dark:text-emerald-100"
            : isPendingProject
            ? "border-indigo-200 bg-gradient-to-b from-indigo-50/60 to-white text-indigo-950 dark:border-indigo-900/50 dark:from-indigo-950/30 dark:to-slate-950 dark:text-indigo-100"
            : isRejected
            ? "border-amber-200 bg-gradient-to-b from-amber-50/60 to-white text-amber-950 dark:border-amber-900/50 dark:from-amber-950/30 dark:to-slate-950 dark:text-amber-100"
            : "border-slate-200 bg-gradient-to-b from-slate-50 to-white text-slate-900 dark:border-slate-800 dark:from-slate-900 dark:to-slate-950 dark:text-slate-100"
        }`}
      >
        <div className="flex justify-center">
          <div
            className={`h-16 w-16 rounded-2xl flex items-center justify-center shadow-md ${
              isVerified
                ? "bg-emerald-600 text-white"
                : isPendingProject
                ? "bg-indigo-600 text-white"
                : isRejected
                ? "bg-amber-600 text-white"
                : "bg-slate-600 text-white"
            }`}
          >
            {isVerified ? (
              <ShieldCheck className="h-8 w-8" />
            ) : isPendingProject ? (
              <FolderGit2 className="h-8 w-8" />
            ) : isRejected ? (
              <AlertTriangle className="h-8 w-8" />
            ) : (
              <XCircle className="h-8 w-8" />
            )}
          </div>
        </div>

        <div className="space-y-1.5 max-w-xl mx-auto">
          <div className="flex items-center justify-center gap-2">
            <Badge
              variant={isVerified ? "verified" : isPendingProject ? "default" : "supported"}
              className="text-xs font-semibold px-3 py-1"
            >
              {isVerified
                ? "Status: VERIFIED"
                : isPendingProject
                ? "Status: BENCHMARK PASSED — PROOF REQUIRED"
                : isRejected
                ? "Status: PROOF REJECTED"
                : "Status: UNVERIFIED"}
            </Badge>
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {isVerified
              ? `${attempt.skillName} Formally Verified!`
              : isPendingProject
              ? `Benchmark Passed — Project Proof Required`
              : isRejected
              ? `Project Proof Needs Refinement`
              : `Benchmark Not Passed`}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isVerified
              ? `Congratulations! You scored ${finalScore}% overall (${mcqScore}% MCQ + ${projectVerification?.overall_project_score}% Project Proof). Your skill badge is live on your public matrix.`
              : isPendingProject
              ? `You scored ${mcqScore}% on the objective MCQ benchmark (passing target: 80%). Submit project evidence below to achieve formal skill verification.`
              : isRejected
              ? evaluation.reasoning || "Project proof did not meet minimum relevance or quality requirements."
              : evaluation.reasoning || `MCQ Score (${mcqScore}%) fell below the required threshold of 80%.`}
          </p>
        </div>

        {/* Score KPI Pills */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <div className="px-5 py-2.5 rounded-2xl bg-white shadow-xs border border-slate-200/80 dark:bg-slate-900 dark:border-slate-800 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">MCQ Benchmark</span>
            <span className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400">
              {mcqScore}%
            </span>
          </div>

          {projectVerification && (
            <div className="px-5 py-2.5 rounded-2xl bg-white shadow-xs border border-slate-200/80 dark:bg-slate-900 dark:border-slate-800 text-center">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Project Evidence</span>
              <span
                className={`text-xl font-bold font-mono ${
                  projectVerification.verified
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {projectVerification.overall_project_score}%
              </span>
            </div>
          )}

          <div className="px-5 py-2.5 rounded-2xl bg-white shadow-xs border border-slate-200/80 dark:bg-slate-900 dark:border-slate-800 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              {projectVerification ? "Final Weighted Score" : "Passing Target"}
            </span>
            <span className="text-xl font-bold font-mono text-slate-800 dark:text-slate-200">
              {projectVerification ? `${finalScore}%` : "80%"}
            </span>
          </div>

          <div className="px-5 py-2.5 rounded-2xl bg-white shadow-xs border border-slate-200/80 dark:bg-slate-900 dark:border-slate-800 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">MCQ Accuracy</span>
            <span className="text-xl font-bold font-mono text-slate-700 dark:text-slate-300">
              {correctCount} / {totalQuestions}
            </span>
          </div>
        </div>
      </div>

      {/* PROJECT PROOF SUBMISSION INTERFACE */}
      {(isPendingProject || isRejected) && (
        <div id="project-proof-section" className="rounded-3xl border border-indigo-200 bg-white p-6 sm:p-8 space-y-6 shadow-md dark:bg-slate-900 dark:border-indigo-950">
          <div className="flex items-start gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 dark:bg-indigo-950/60 dark:text-indigo-400">
              <FolderGit2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Submit Project Proof for {attempt.skillName}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Provide real project evidence (GitHub repo, live site, or code sample) proving practical competency in {attempt.skillName}. Our AI engine will evaluate your code artifacts against the benchmark blueprint.
              </p>
            </div>
          </div>

          {proofError && (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{proofError}</span>
            </div>
          )}

          <form onSubmit={handleProjectProofSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Project Title *
                </label>
                <Input
                  placeholder={`e.g. Next.js ${attempt.skillName} Full-Stack Application`}
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Artifact Type
                </label>
                <select
                  value={evidenceType}
                  onChange={(e) => setEvidenceType(e.target.value as any)}
                  className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 focus:outline-hidden"
                >
                  <option value="github_repo">GitHub Repository</option>
                  <option value="live_demo">Live Web Application</option>
                  <option value="code_sample">Code Sample / Gist</option>
                  <option value="other">Other Technical Project</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Public Project / Repository URL *
              </label>
              <Input
                placeholder="https://github.com/username/project-repo"
                value={projectUrl}
                onChange={(e) => setProjectUrl(e.target.value)}
                className="text-xs font-mono"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Technical Project Description & Architecture *
              </label>
              <textarea
                placeholder={`Describe how ${attempt.skillName} was implemented, key design patterns used, state/type management, and performance optimizations...`}
                rows={4}
                value={projectDescription}
                onChange={(e) => setProjectDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 focus:outline-hidden"
                required
              />
            </div>

            <Button
              type="submit"
              disabled={isSubmittingProof}
              className="w-full gap-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-xl shadow-xs"
            >
              {isSubmittingProof ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Evaluating Project Evidence with AI…</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Submit Project Proof for Final Verification</span>
                </>
              )}
            </Button>
          </form>
        </div>
      )}

      {/* AI PROJECT VERIFICATION REPORT (If Submitted) */}
      {projectVerification && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:bg-slate-950 dark:border-slate-800 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                AI Project Evidence Evaluation Summary
              </h3>
            </div>
            <Badge variant={projectVerification.verified ? "verified" : "supported"}>
              {projectVerification.verified ? "Evidence Accepted" : "Evidence Needs Work"}
            </Badge>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed bg-slate-50 p-3.5 rounded-xl dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
            {projectVerification.reasoning}
          </p>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 text-center space-y-0.5">
              <span className="text-[10px] text-slate-500 font-semibold block">Skill Relevance</span>
              <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">
                {projectVerification.skill_relevance_score}%
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 text-center space-y-0.5">
              <span className="text-[10px] text-slate-500 font-semibold block">Technical Quality</span>
              <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">
                {projectVerification.technical_quality_score}%
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 text-center space-y-0.5">
              <span className="text-[10px] text-slate-500 font-semibold block">Artifact Validity</span>
              <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">
                {projectVerification.evidence_score}%
              </span>
            </div>
          </div>

          {projectVerification.red_flags && projectVerification.red_flags.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 text-xs space-y-1">
              <span className="font-semibold block">Evaluator Notes & Flags:</span>
              <ul className="list-disc list-inside space-y-0.5">
                {projectVerification.red_flags.map((flag, idx) => (
                  <li key={idx}>{flag}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* COMPETENCY BREAKDOWN */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:bg-slate-950 dark:border-slate-800 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <BarChart2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Competency Performance Breakdown
          </h3>
        </div>

        <div className="space-y-3 pt-2">
          {Object.entries(competencyScores).map(([compId, compScore]) => {
            const compPassed = compScore >= 60;

            return (
              <div key={compId} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {compId.replace(/_/g, " ").toUpperCase()}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        compPassed ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {compScore}%
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                        compPassed
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                      }`}
                    >
                      {compPassed ? "Met" : "Deficit"}
                    </span>
                  </div>
                </div>

                <div className="w-full bg-slate-100 rounded-full h-2 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-2 rounded-full transition-all duration-500 ${
                      compPassed ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                    style={{ width: `${compScore}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ACTION BUTTONS */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        {isPendingProject && (
          <a href="#project-proof-section">
            <Button variant="primary" className="gap-2 text-xs font-semibold w-full sm:w-auto bg-indigo-600 text-white">
              <span>Submit Project Proof</span>
              <FolderGit2 className="h-4 w-4" />
            </Button>
          </a>
        )}

        {isVerified && (
          <Link href="/dashboard/certificates">
            <Button variant="primary" className="gap-2 text-xs font-semibold w-full sm:w-auto bg-emerald-600 text-white hover:bg-emerald-700">
              <Award className="h-4 w-4" />
              <span>View Verified Credential</span>
            </Button>
          </Link>
        )}

        <Link href="/dashboard/skills">
          <Button variant="outline" className="gap-2 text-xs font-semibold w-full sm:w-auto">
            <span>View Skills Matrix</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>

        <Link href="/dashboard/assessments">
          <Button variant="outline" className="gap-2 text-xs font-semibold w-full sm:w-auto">
            <span>Assessments Hub</span>
          </Button>
        </Link>

        <Button
          variant="ghost"
          onClick={() => setShowReview((prev) => !prev)}
          className="gap-1.5 text-xs text-slate-600 hover:text-slate-900 w-full sm:w-auto dark:text-slate-400"
        >
          <BookOpen className="h-4 w-4" />
          <span>{showReview ? "Hide Question Explanations" : "Review Question Explanations"}</span>
        </Button>
      </div>

      {/* DETAILED QUESTION REVIEW ACCORDION */}
      {showReview && (
        <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Technical Explanations & Rationale
          </h3>

          <div className="space-y-4">
            {attempt.questions.map((q, idx) => {
              const explanation = explanations[q.id];
              const userAnswer = attempt.submitted_answers[q.id];

              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3 dark:bg-slate-950 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-400">Question {idx + 1}</span>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                      {q.competency}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                    {q.question}
                  </p>

                  {userAnswer && (
                    <div className="text-xs text-slate-500">
                      Your answer: <strong className="uppercase font-mono">{userAnswer}</strong>
                    </div>
                  )}

                  {explanation && (
                    <div className="p-3 rounded-xl bg-slate-50 text-slate-700 text-xs leading-relaxed dark:bg-slate-900 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
                      <strong className="block font-semibold mb-0.5 text-slate-900 dark:text-slate-100">
                        Technical Rationale:
                      </strong>
                      {explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
