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
    // Client-side guard: Identity verification is Coming Soon
    setErrorMsg("Identity verification is coming soon.");
    setIsSubmitting(false);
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
          <Badge variant="outline" className="gap-1.5 py-1 px-3 border-amber-300 bg-amber-50/50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Coming Soon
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
            <div className="pt-1">
              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                Verification flow paused (Coming Soon)
              </span>
            </div>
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
              {rejectionReason ? ` (${rejectionReason})` : " Identity verification is currently suspended (Coming Soon)."}
            </p>
          </div>
        );

      case "unverified":
      default:
        return (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Identity verification powered by Persona KYC is coming soon.
            Once enabled, members will be able to confirm their real-world identity to earn the verified badge and prevent impersonation.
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

    if (status === "verified") {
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
    }

    // For unverified, pending, needs_review, and rejected:
    // Initiation or re-verification is disabled while in Coming Soon mode
    return (
      <Button
        variant="outline"
        size="sm"
        disabled
        className="text-xs gap-1.5 opacity-60 cursor-not-allowed"
      >
        <Clock className="h-3.5 w-3.5" />
        Coming Soon
      </Button>
    );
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
          Cryptographic identity verification powered by Persona (Coming Soon).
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
