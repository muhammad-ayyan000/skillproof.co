"use client";

import * as React from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  startIdentityVerification,
  getIdentityVerificationStatus,
} from "@/lib/actions/identity";
import { IdentityVerificationStatus } from "@/lib/identity/types";

interface IdentityVerificationCardProps {
  className?: string;
  initialStatus?: IdentityVerificationStatus;
}

const POLLING_INTERVAL_MS = 4000;
const MAX_POLL_COUNT = 30; // Max 2 minutes of active polling

export function IdentityVerificationCard({
  className,
  initialStatus,
}: IdentityVerificationCardProps) {
  const [status, setStatus] = React.useState<IdentityVerificationStatus>(
    initialStatus || "unverified"
  );
  const [verificationUrl, setVerificationUrl] = React.useState<string | null>(null);
  const [completedAt, setCompletedAt] = React.useState<string | undefined>(undefined);
  const [rejectionReason, setRejectionReason] = React.useState<string | undefined>(undefined);
  const [isLoadingStatus, setIsLoadingStatus] = React.useState(!initialStatus);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isPolling, setIsPolling] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successNotice, setSuccessNotice] = React.useState<string | null>(null);

  const pollCountRef = React.useRef(0);

  const fetchStatus = React.useCallback(async (isBackgroundPoll = false) => {
    if (!isBackgroundPoll) {
      setIsLoadingStatus(true);
      setErrorMsg(null);
    }
    try {
      const res = await getIdentityVerificationStatus();
      if (res.success && res.status) {
        setStatus(res.status);
        setCompletedAt(res.completedAt);
        setRejectionReason(res.rejectionReason);

        // If status transitioned out of pending, clear any notices
        if (res.status === "verified") {
          setSuccessNotice(null);
          setVerificationUrl(null);
        }
      } else if (res.error && !isBackgroundPoll) {
        setErrorMsg(res.error);
      }
    } catch {
      if (!isBackgroundPoll) {
        setErrorMsg("Failed to load identity verification status.");
      }
    } finally {
      if (!isBackgroundPoll) {
        setIsLoadingStatus(false);
      }
    }
  }, []);

  // Initial status load
  React.useEffect(() => {
    if (!initialStatus) {
      fetchStatus(false);
    }
  }, [initialStatus, fetchStatus]);

  // Lightweight status polling while in 'pending' state
  React.useEffect(() => {
    if (status !== "pending") {
      setIsPolling(false);
      pollCountRef.current = 0;
      return;
    }

    setIsPolling(true);
    pollCountRef.current = 0;

    const intervalId = setInterval(async () => {
      pollCountRef.current += 1;
      if (pollCountRef.current > MAX_POLL_COUNT) {
        setIsPolling(false);
        clearInterval(intervalId);
        return;
      }
      await fetchStatus(true);
    }, POLLING_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [status, fetchStatus]);

  const handleStartVerification = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessNotice(null);

    try {
      const result = await startIdentityVerification();
      if (!result.success || !result.session) {
        setErrorMsg(result.error || "Identity verification is temporarily unavailable. Please try again shortly.");
        return;
      }

      const { session } = result;
      setStatus(session.status);

      if (session.verificationUrl) {
        setVerificationUrl(session.verificationUrl);
        setSuccessNotice("Persona verification session initialized. Opening flow in a secure window...");
        // Safely open in a controlled new window/tab using exact one-time URL returned by server
        window.open(session.verificationUrl, "_blank", "noopener,noreferrer");
      } else {
        setSuccessNotice("Verification inquiry active. Awaiting review.");
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || "Identity verification is temporarily unavailable. Please try again shortly."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderBadge = () => {
    switch (status) {
      case "verified":
        return (
          <Badge variant="verified" className="gap-1.5 py-1 px-3">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Identity Verified
          </Badge>
        );
      case "pending":
        return (
          <Badge variant="pending" className="gap-1.5 py-1 px-3">
            <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 animate-pulse" />
            Verification in progress
          </Badge>
        );
      case "needs_review":
        return (
          <Badge variant="warning" className="gap-1.5 py-1 px-3">
            <AlertCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Needs review
          </Badge>
        );
      case "rejected":
        return (
          <Badge variant="outline" className="gap-1.5 py-1 px-3 border-rose-300 bg-rose-50/50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
            Verification declined
          </Badge>
        );
      case "unverified":
      default:
        return (
          <Badge variant="unverified" className="gap-1.5 py-1 px-3">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            Unverified
          </Badge>
        );
    }
  };

  const renderContent = () => {
    switch (status) {
      case "verified":
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium text-sm">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Identity Verified</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Your real-world identity is verified via Persona.
              Your profile displays the verified identity badge and unlocks protected skills assessments.
            </p>
            {completedAt && (
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Verified on {new Date(completedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
              </p>
            )}
          </div>
        );

      case "pending":
        return (
          <div className="space-y-3">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Identity verification is in progress.
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Your Persona inquiry has been submitted and is processing.
              Once authoritative results are received via webhook, this status will update automatically.
            </p>
            {verificationUrl && (
              <div className="flex items-center gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(verificationUrl, "_blank", "noopener,noreferrer")}
                  className="text-xs gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Resume Verification
                </Button>
              </div>
            )}
          </div>
        );

      case "needs_review":
        return (
          <div className="space-y-2">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Verification requires additional review.
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Your identity submission is undergoing manual compliance review by Persona.
              No further action is required from you at this time.
            </p>
          </div>
        );

      case "rejected":
        return (
          <div className="space-y-2">
            <p className="text-xs font-medium text-rose-800 dark:text-rose-300">
              Identity verification was not approved.
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Your previous verification attempt could not be approved.
              {rejectionReason ? ` (${rejectionReason})` : " You may initiate a new verification attempt below."}
            </p>
          </div>
        );

      case "unverified":
      default:
        return (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Confirm your real-world identity with Persona KYC to earn the verified badge,
            prevent impersonation, and unlock protected assessment benchmarks.
          </p>
        );
    }
  };

  const renderAction = () => {
    if (isLoadingStatus) {
      return (
        <Button variant="outline" size="sm" disabled className="text-xs">
          Loading...
        </Button>
      );
    }

    switch (status) {
      case "verified":
        return (
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchStatus(false)}
            className="text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
            Refresh Status
          </Button>
        );

      case "pending":
        return (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleStartVerification}
              disabled={isSubmitting}
              className="text-xs gap-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5 text-indigo-600" />
              Resume Verification
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchStatus(false)}
              disabled={isLoadingStatus}
              className="text-xs gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-indigo-600 ${isPolling ? "animate-spin" : ""}`} />
              Refresh Status
            </Button>
          </div>
        );

      case "needs_review":
        return (
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchStatus(false)}
            className="text-xs gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5 text-amber-600" />
            Refresh Status
          </Button>
        );

      case "rejected":
        return (
          <Button
            variant="primary"
            size="sm"
            onClick={handleStartVerification}
            disabled={isSubmitting}
            className="text-xs gap-1.5"
          >
            {isSubmitting ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            Re-verify Identity
          </Button>
        );

      case "unverified":
      default:
        return (
          <Button
            variant="primary"
            size="sm"
            onClick={handleStartVerification}
            disabled={isSubmitting}
            className="text-xs gap-1.5"
          >
            {isSubmitting ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Verify Identity
          </Button>
        );
    }
  };

  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <CardTitle className="text-base">Identity Verification</CardTitle>
          </div>
          <div>{renderBadge()}</div>
        </div>
        <CardDescription className="text-xs">
          Cryptographic identity verification powered by Persona.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {renderContent()}

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {successNotice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            {successNotice}
          </div>
        )}
      </CardContent>

      <CardFooter className="pt-2 border-t border-slate-100 flex items-center justify-between dark:border-slate-800">
        <span className="text-[11px] text-slate-400 dark:text-slate-500">
          Provider: Persona
        </span>
        <div className="flex items-center gap-2">{renderAction()}</div>
      </CardFooter>
    </Card>
  );
}
