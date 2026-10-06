"use client";

import * as React from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import {
  Clock,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Send,
  HelpCircle,
  Code2,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  getAssessmentAttempt,
  submitAssessmentAttempt,
} from "@/lib/actions/assessments";
import { SanitizedAssessmentAttempt, AssessmentQuestion } from "@/types/database";

export default function AssessmentRunnerPage() {
  const router = useRouter();
  const params = useParams();
  const attemptId = params.attemptId as string;

  const [attempt, setAttempt] = React.useState<SanitizedAssessmentAttempt | null>(null);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [remainingSeconds, setRemainingSeconds] = React.useState<number>(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [showConfirmModal, setShowConfirmModal] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Load Attempt
  React.useEffect(() => {
    let mounted = true;
    async function load() {
      setIsLoading(true);
      try {
        const res = await getAssessmentAttempt(attemptId);
        if (!mounted) return;

        if (res.error || !res.data) {
          setError(res.error || "Failed to load assessment attempt.");
        } else {
          const att = res.data;
          // If already evaluated, redirect to result
          if (att.status === "passed" || att.status === "failed") {
            router.replace(`/dashboard/assessments/${attemptId}/result`);
            return;
          }
          setAttempt(att);
          setAnswers(att.submitted_answers || {});
          setRemainingSeconds(att.remaining_seconds);
        }
      } catch (err) {
        if (mounted) setError("Failed to load assessment.");
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [attemptId, router]);

  const handleAutoSubmit = React.useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await submitAssessmentAttempt(attemptId, answers);
      router.push(`/dashboard/assessments/${attemptId}/result`);
    } catch {
      setError("Auto-submission failed. Please retry submitting.");
      setIsSubmitting(false);
    }
  }, [attemptId, answers, isSubmitting, router]);

  // Live Timer Countdown & Auto-Submit on Expiration
  React.useEffect(() => {
    if (!attempt || attempt.status !== "in_progress" || remainingSeconds <= 0) return;

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [attempt, remainingSeconds, handleAutoSubmit]);

  const handleSelectOption = (questionId: string, optionId: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: optionId,
    }));
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await submitAssessmentAttempt(attemptId, answers);
      if (res.error) {
        setError(res.error);
        setIsSubmitting(false);
        setShowConfirmModal(false);
      } else {
        router.push(`/dashboard/assessments/${attemptId}/result`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit assessment.");
      setIsSubmitting(false);
      setShowConfirmModal(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <div className="h-10 w-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading practical assessment challenge…
        </p>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="max-w-md mx-auto my-16 p-6 rounded-2xl border border-red-200 bg-white dark:bg-slate-900 dark:border-red-900/50 text-center space-y-4">
        <AlertTriangle className="h-10 w-10 text-red-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Assessment Error</h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">{error || "Attempt not accessible."}</p>
        <Link href="/dashboard/assessments">
          <Button variant="outline" size="sm" className="mt-2 text-xs">
            Return to Assessments Hub
          </Button>
        </Link>
      </div>
    );
  }

  const questions = attempt.questions;
  const currentQ: AssessmentQuestion | undefined = questions[currentIndex];
  const totalQuestions = questions.length;
  const answeredCount = Object.keys(answers).length;
  const isLastQuestion = currentIndex === totalQuestions - 1;

  // Format Time Remaining
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const timeFormatted = `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  const isUrgent = remainingSeconds < 300; // < 5 mins

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-16">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:bg-slate-900 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/assessments">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-500">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {attempt.skillName} Benchmark
              </h2>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                {attempt.category}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Question {currentIndex + 1} of {totalQuestions} • {answeredCount} answered
            </p>
          </div>
        </div>

        {/* Live Countdown Timer */}
        <div
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono text-xs font-bold transition-colors ${
            isUrgent
              ? "border-red-200 bg-red-50 text-red-600 dark:bg-red-950/40 dark:border-red-900 dark:text-red-400 animate-pulse"
              : "border-slate-200 bg-slate-50 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>{timeFormatted}</span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-100 rounded-full h-1.5 dark:bg-slate-800 overflow-hidden">
        <div
          className="bg-indigo-600 h-1.5 rounded-full transition-all duration-300 dark:bg-indigo-500"
          style={{ width: `${(answeredCount / totalQuestions) * 100}%` }}
        />
      </div>

      {/* Question Card */}
      {currentQ && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 space-y-6 shadow-xs dark:bg-slate-950 dark:border-slate-800">
          {/* Question Metadata Tags */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {currentQ.competency.replace(/_/g, " ").toUpperCase()}
            </span>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                currentQ.difficulty === "expert"
                  ? "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300"
                  : currentQ.difficulty === "advanced"
                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  : currentQ.difficulty === "intermediate"
                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                  : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
              }`}
            >
              {currentQ.difficulty}
            </span>
          </div>

          {/* Prompt */}
          <div className="space-y-4">
            <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {currentQ.question}
            </h3>

            {/* Code Snippet if present */}
            {currentQ.code_snippet && (
              <div className="relative rounded-xl bg-slate-900 p-4 font-mono text-xs text-slate-100 overflow-x-auto shadow-inner border border-slate-800">
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pb-2 mb-2 border-b border-slate-800">
                  <Code2 className="h-3 w-3" />
                  <span>Code Context</span>
                </div>
                <pre className="leading-relaxed">
                  <code>{currentQ.code_snippet}</code>
                </pre>
              </div>
            )}
          </div>

          {/* 4 Answer Options */}
          <div className="space-y-3 pt-2">
            {currentQ.options.map((opt) => {
              const isSelected = answers[currentQ.id] === opt.id;

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectOption(currentQ.id, opt.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 group cursor-pointer ${
                    isSelected
                      ? "border-indigo-600 bg-indigo-50/50 shadow-xs dark:bg-indigo-950/40 dark:border-indigo-500"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:bg-slate-900 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-850"
                  }`}
                >
                  <div
                    className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 font-mono text-[11px] font-bold transition-colors ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500"
                        : "border-slate-300 text-slate-500 group-hover:border-slate-400 dark:border-slate-700 dark:text-slate-400"
                    }`}
                  >
                    {opt.id.toUpperCase()}
                  </div>
                  <span
                    className={`text-xs sm:text-sm leading-relaxed transition-colors ${
                      isSelected
                        ? "font-medium text-slate-900 dark:text-slate-100"
                        : "text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {opt.text}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800 shadow-xs">
        {/* Jump Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {questions.map((q, idx) => {
            const isAnswered = Boolean(answers[q.id]);
            const isCurrent = idx === currentIndex;

            return (
              <button
                key={q.id}
                onClick={() => setCurrentIndex(idx)}
                className={`h-7 w-7 rounded-lg text-xs font-semibold font-mono transition-all flex items-center justify-center ${
                  isCurrent
                    ? "ring-2 ring-indigo-600 bg-indigo-600 text-white dark:ring-indigo-400"
                    : isAnswered
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentIndex === 0}
            className="text-xs"
          >
            Previous
          </Button>

          {isLastQuestion ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowConfirmModal(true)}
              className="text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Submit Challenge</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
              className="text-xs gap-1.5 font-semibold"
            >
              <span>Next</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="max-w-md w-full rounded-2xl bg-white p-6 shadow-2xl space-y-4 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center dark:bg-indigo-950 dark:text-indigo-400">
                <HelpCircle className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Submit Assessment?
              </h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              You have answered <strong className="text-slate-900 dark:text-slate-100">{answeredCount}</strong> of{" "}
              <strong>{totalQuestions}</strong> questions.
              {answeredCount < totalQuestions && (
                <span className="block text-amber-600 dark:text-amber-400 mt-1 font-semibold">
                  Warning: You have {totalQuestions - answeredCount} unanswered question(s). Unanswered questions receive 0 points.
                </span>
              )}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowConfirmModal(false)}
                disabled={isSubmitting}
                className="text-xs"
              >
                Continue Answering
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                {isSubmitting ? (
                  <span>Evaluating Answers…</span>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirm & Finish</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
