"use client";

import * as React from "react";
import { ProviderMetadata } from "@/types/providers";
import { SanitizedConnectedAccount } from "@/lib/actions/connected-accounts";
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
import { Input } from "@/components/ui/input";
import {
  Github,
  Linkedin,
  Palette,
  Dribbble,
  MessageSquare,
  Globe,
  CheckCircle2,
  Lock,
  ArrowUpRight,
  RefreshCw,
  Unlink,
  AlertCircle,
  Clock,
  ExternalLink,
  X,
  Loader2,
} from "lucide-react";

interface ProviderCardProps {
  provider: ProviderMetadata;
  connectedAccount?: SanitizedConnectedAccount | null;
  onSync?: (accountId: string, providerId: string) => Promise<void>;
  onDisconnect?: (accountId: string, providerId: string) => Promise<void>;
  onConnectVercelUrl?: (url: string) => Promise<{ success?: boolean; error?: string }>;
  onConnectBehanceUrl?: (url: string) => Promise<{ success?: boolean; error?: string }>;
}

const PROVIDER_CONNECT_URLS: Partial<Record<string, string>> = {
  github: "/api/auth/github/start",
  dribbble: "/api/auth/dribbble/start",
};

const PROVIDER_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Github,
  Linkedin,
  Palette,
  Dribbble,
  MessageSquare,
  Globe,
};

export function ProviderCard({
  provider,
  connectedAccount,
  onSync,
  onDisconnect,
  onConnectVercelUrl,
  onConnectBehanceUrl,
}: ProviderCardProps) {
  const Icon = PROVIDER_ICONS[provider.iconName] || Globe;
  const isAvailable = provider.status === "available";
  const isConnected = !!connectedAccount;
  const hasError = connectedAccount?.connection_status === "error";
  const isPendingSync = isConnected && !connectedAccount?.last_synced_at;

  const [isSyncing, setIsSyncing] = React.useState(false);
  const [isDisconnecting, setIsDisconnecting] = React.useState(false);

  // Vercel URL Modal State
  const [isVercelModalOpen, setIsVercelModalOpen] = React.useState(false);
  const [vercelUrlInput, setVercelUrlInput] = React.useState("");
  const [isVerifyingVercel, setIsVerifyingVercel] = React.useState(false);
  const [vercelError, setVercelError] = React.useState<string | null>(null);
  const [vercelSuccess, setVercelSuccess] = React.useState<string | null>(null);

  // Behance URL Modal State
  const [isBehanceModalOpen, setIsBehanceModalOpen] = React.useState(false);
  const [behanceUrlInput, setBehanceUrlInput] = React.useState("");
  const [isVerifyingBehance, setIsVerifyingBehance] = React.useState(false);
  const [behanceError, setBehanceError] = React.useState<string | null>(null);
  const [behanceSuccess, setBehanceSuccess] = React.useState<string | null>(null);

  const handleSync = async () => {
    if (!connectedAccount || isSyncing) return;
    setIsSyncing(true);
    try {
      await onSync?.(connectedAccount.id, provider.id);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!connectedAccount || isDisconnecting) return;
    if (!window.confirm(`Disconnect your ${provider.name} account? All synced evidence will be removed.`)) return;
    setIsDisconnecting(true);
    try {
      await onDisconnect?.(connectedAccount.id, provider.id);
    } finally {
      setIsDisconnecting(false);
    }
  };

  const handleVercelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vercelUrlInput.trim() || isVerifyingVercel) return;

    setIsVerifyingVercel(true);
    setVercelError(null);
    setVercelSuccess(null);

    try {
      const res = await onConnectVercelUrl?.(vercelUrlInput.trim());
      if (res?.error) {
        setVercelError(res.error);
      } else {
        setVercelSuccess("✓ Vercel deployment verified");
        setTimeout(() => {
          setIsVercelModalOpen(false);
          setVercelUrlInput("");
          setVercelSuccess(null);
        }, 1200);
      }
    } catch (err: unknown) {
      setVercelError(err instanceof Error ? err.message : "Unable to verify this Vercel URL.");
    } finally {
      setIsVerifyingVercel(false);
    }
  };

  const handleBehanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!behanceUrlInput.trim() || isVerifyingBehance) return;

    setIsVerifyingBehance(true);
    setBehanceError(null);
    setBehanceSuccess(null);

    try {
      const res = await onConnectBehanceUrl?.(behanceUrlInput.trim());
      if (res?.error) {
        setBehanceError(res.error);
      } else {
        setBehanceSuccess("✓ Behance page verified");
        setTimeout(() => {
          setIsBehanceModalOpen(false);
          setBehanceUrlInput("");
          setBehanceSuccess(null);
        }, 1200);
      }
    } catch (err: unknown) {
      setBehanceError(
        err instanceof Error ? err.message : "We couldn't verify this Behance page. Make sure the URL is public and accessible."
      );
    } finally {
      setIsVerifyingBehance(false);
    }
  };

  const lastSyncedLabel = connectedAccount?.last_synced_at
    ? `Last synced ${new Date(connectedAccount.last_synced_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : null;

  return (
    <>
      <Card className="flex flex-col justify-between border-slate-200/90 shadow-xs hover:shadow-md transition-shadow dark:border-slate-800">
        <CardHeader className="pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700">
                <Icon className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-base font-bold">{provider.name}</CardTitle>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">
                  {provider.category}
                </span>
              </div>
            </div>

            <div>
              {isConnected && hasError ? (
                <Badge variant="warning" className="gap-1">
                  <AlertCircle className="h-3 w-3" />
                  <span>Error</span>
                </Badge>
              ) : isConnected ? (
                <Badge variant="verified" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Connected</span>
                </Badge>
              ) : isAvailable ? (
                <Badge variant="outline" className="border-indigo-200 text-indigo-700 bg-indigo-50/50 dark:border-indigo-800 dark:text-indigo-300 dark:bg-indigo-950/40">
                  Ready to Link
                </Badge>
              ) : (
                <Badge variant="secondary" className="gap-1 text-slate-500 dark:text-slate-400">
                  <Lock className="h-3 w-3" />
                  <span>Coming Soon</span>
                </Badge>
              )}
            </div>
          </div>

          <CardDescription className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
            {provider.description}
          </CardDescription>
        </CardHeader>

        <CardContent className="pb-4">
          <div className="space-y-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                Verifiable Evidence
              </p>
              <div className="flex flex-wrap gap-1.5">
                {provider.evidenceTypes.map((evidence) => (
                  <span
                    key={evidence}
                    className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {evidence}
                  </span>
                ))}
              </div>
            </div>

            {/* Connected Account Details */}
            {isConnected && connectedAccount && (
              <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-1.5 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-hidden">
                    {connectedAccount.avatar_url && (
                      <img
                        src={connectedAccount.avatar_url}
                        alt={connectedAccount.provider_username}
                        className="h-5 w-5 rounded-full border border-slate-200 shrink-0 dark:border-slate-700"
                      />
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                        {connectedAccount.provider_username}
                      </span>
                      {(provider.id === "behance" || (connectedAccount.metadata as any)?.connection_type === "public_url") && (
                        <span className="text-[10px] text-emerald-600 font-medium dark:text-emerald-400">
                          ✓ Verified via public URL
                        </span>
                      )}
                    </div>
                  </div>
                  {connectedAccount.profile_url && (
                    <a
                      href={connectedAccount.profile_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 flex items-center gap-1 text-[11px]"
                    >
                      <span>View Profile</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {isPendingSync ? (
                  <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                    <Clock className="h-3 w-3" />
                    <span className="text-[11px] font-medium">Pending initial sync</span>
                  </div>
                ) : lastSyncedLabel ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Last verified: {new Date(connectedAccount.last_synced_at!).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </p>
                ) : null}

                {hasError && connectedAccount.last_sync_error && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 line-clamp-2">
                    {connectedAccount.last_sync_error}
                  </p>
                )}
              </div>
            )}
          </div>
        </CardContent>

        <CardFooter className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 dark:border-slate-800">
          {isConnected ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                onClick={handleDisconnect}
                disabled={isDisconnecting || isSyncing}
              >
                <Unlink className="h-3.5 w-3.5" />
                {isDisconnecting ? "Disconnecting…" : "Disconnect"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-xs gap-1.5"
                onClick={handleSync}
                disabled={isSyncing || isDisconnecting}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                {isSyncing ? "Verifying…" : (provider.id === "behance" || provider.id === "vercel" ? "Re-verify" : "Sync Now")}
              </Button>
            </>
          ) : isAvailable ? (
            <>
              <span className="text-[11px] text-slate-400 font-medium dark:text-slate-500">
                Public data only · No write access
              </span>
              {provider.id === "vercel" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1.5"
                  onClick={() => setIsVercelModalOpen(true)}
                >
                  <span>Connect</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              ) : provider.id === "behance" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1.5"
                  onClick={() => setIsBehanceModalOpen(true)}
                >
                  <span>Connect</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <a href={PROVIDER_CONNECT_URLS[provider.id] || "#"}>
                  <Button variant="outline" size="sm" className="text-xs gap-1.5">
                    <span>Connect</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </a>
              )}
            </>
          ) : (
            <>
              <span className="text-[11px] text-slate-400 font-medium dark:text-slate-500">
                Provider ID: <code className="font-mono">{provider.id}</code>
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-slate-400 cursor-not-allowed dark:text-slate-500"
                disabled
              >
                In Roadmap
              </Button>
            </>
          )}
        </CardFooter>
      </Card>

      {/* Vercel Project URL Modal */}
      {isVercelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-in fade-in-0">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 dark:border dark:border-slate-800 space-y-4 relative">
            <button
              onClick={() => {
                setIsVercelModalOpen(false);
                setVercelError(null);
                setVercelSuccess(null);
              }}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Connect your Vercel project
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submit a public Vercel deployment URL to verify your live application.
              </p>
            </div>

            <form onSubmit={handleVercelSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Vercel Project URL
                </label>
                <Input
                  type="url"
                  placeholder="https://your-project.vercel.app"
                  value={vercelUrlInput}
                  onChange={(e) => setVercelUrlInput(e.target.value)}
                  disabled={isVerifyingVercel}
                  required
                  className="text-sm"
                />
              </div>

              {vercelError && (
                <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{vercelError}</span>
                </div>
              )}

              {vercelSuccess && (
                <div className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{vercelSuccess}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsVercelModalOpen(false)}
                  disabled={isVerifyingVercel}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isVerifyingVercel || !vercelUrlInput.trim()}>
                  {isVerifyingVercel ? (
                    <>
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                      <span>Verifying deployment...</span>
                    </>
                  ) : (
                    "Verify Vercel Project"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Behance URL Modal */}
      {isBehanceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-in fade-in-0">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 dark:border dark:border-slate-800 space-y-4 relative">
            <button
              onClick={() => {
                setIsBehanceModalOpen(false);
                setBehanceError(null);
                setBehanceSuccess(null);
              }}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Connect Behance
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Paste your Behance profile or project URL to verify your creative work.
              </p>
            </div>

            <form onSubmit={handleBehanceSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Behance Profile or Project URL
                </label>
                <Input
                  type="url"
                  placeholder="https://www.behance.net/username"
                  value={behanceUrlInput}
                  onChange={(e) => setBehanceUrlInput(e.target.value)}
                  disabled={isVerifyingBehance}
                  required
                  className="text-sm"
                />
                <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
                  <p className="font-medium text-slate-600 dark:text-slate-400">Input examples:</p>
                  <p className="font-mono text-[10px] text-slate-500">https://www.behance.net/username</p>
                  <p className="font-mono text-[10px] text-slate-500">https://www.behance.net/gallery/123456789/project-name</p>
                </div>
              </div>

              {behanceError && (
                <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{behanceError}</span>
                </div>
              )}

              {behanceSuccess && (
                <div className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{behanceSuccess}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsBehanceModalOpen(false)}
                  disabled={isVerifyingBehance}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isVerifyingBehance || !behanceUrlInput.trim()}>
                  {isVerifyingBehance ? (
                    <>
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                      <span>Verifying URL...</span>
                    </>
                  ) : (
                    "Verify URL"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
