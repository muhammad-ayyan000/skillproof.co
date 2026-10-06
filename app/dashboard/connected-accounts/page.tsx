"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SUPPORTED_PROVIDERS } from "@/lib/constants/providers";
import { ProviderCard } from "@/components/connected-accounts/provider-card";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Link2 } from "lucide-react";
import {
  getConnectedAccounts,
  syncGitHubAccount,
  disconnectGitHubAccount,
  connectVercelUrlAction,
  syncVercelAccount,
  disconnectVercelAccount,
  connectBehanceUrlAction,
  syncBehanceAccount,
  disconnectBehanceAccount,
  syncDribbbleAccount,
  disconnectDribbbleAccount,
  type SanitizedConnectedAccount,
} from "@/lib/actions/connected-accounts";

function StatusToast({ message, type }: { message: string; type: "success" | "error" }) {
  return (
    <div
      className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 shadow-lg text-sm font-medium transition-all animate-in slide-in-from-bottom-4 ${
        type === "success"
          ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-200"
          : "bg-red-50 border-red-200 text-red-800 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200"
      }`}
    >
      {message}
    </div>
  );
}

export default function ConnectedAccountsPage() {
  const router = useRouter();
  const [accounts, setAccounts] = React.useState<SanitizedConnectedAccount[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [toast, setToast] = React.useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAccounts = React.useCallback(async () => {
    const result = await getConnectedAccounts();
    if (result.error) {
      console.error("[Connected Accounts] Failed to load connected accounts:", result.error);
      showToast(`Failed to load accounts: ${result.error}`, "error");
    }
    if (result.data) setAccounts(result.data);
    setIsLoading(false);
  }, []);

  React.useEffect(() => {
    loadAccounts();

    // Parse and display URL status/error messages after OAuth redirect
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");
    const error = params.get("error");
    const provider = params.get("provider");

    if (status === "connected") {
      const label = provider ? `${provider.charAt(0).toUpperCase() + provider.slice(1)} account` : "Account";
      showToast(`${label} connected successfully.`, "success");
      loadAccounts();
      router.replace("/dashboard/connected-accounts");
    } else if (error) {
      showToast(decodeURIComponent(error), "error");
      router.replace("/dashboard/connected-accounts");
    }
  }, [loadAccounts, router]);

  const handleConnectVercelUrl = async (url: string) => {
    const result = await connectVercelUrlAction(url);
    if (result.error) {
      return { error: result.error };
    }
    showToast("Vercel project deployment verified!", "success");
    await loadAccounts();
    return { success: true };
  };

  const handleConnectBehanceUrl = async (url: string) => {
    const result = await connectBehanceUrlAction(url);
    if (result.error) {
      return { error: result.error };
    }
    showToast("Behance page verified!", "success");
    await loadAccounts();
    return { success: true };
  };

  const handleSync = async (accountId: string, providerId: string) => {
    const result = providerId === "vercel"
      ? await syncVercelAccount(accountId)
      : providerId === "behance"
      ? await syncBehanceAccount(accountId)
      : providerId === "dribbble"
      ? await syncDribbbleAccount(accountId)
      : await syncGitHubAccount(accountId);

    if (result.error) {
      showToast(result.error, "error");
    } else {
      const label =
        providerId === "vercel"
          ? "project deployment"
          : providerId === "behance"
          ? "Behance portfolio"
          : providerId === "dribbble"
          ? "shots"
          : "repositories";
      showToast(
        result.message
          ? "Sync is already in progress."
          : `Verified ${result.data?.count ?? 0} ${label} successfully.`,
        "success"
      );
      await loadAccounts();
    }
  };

  const handleDisconnect = async (accountId: string, providerId: string) => {
    const result = providerId === "vercel"
      ? await disconnectVercelAccount(accountId)
      : providerId === "behance"
      ? await disconnectBehanceAccount(accountId)
      : providerId === "dribbble"
      ? await disconnectDribbbleAccount(accountId)
      : await disconnectGitHubAccount(accountId);

    if (result.error) {
      showToast(result.error, "error");
    } else {
      showToast("Account disconnected and evidence removed.", "success");
      await loadAccounts();
    }
  };

  const getConnectedAccountForProvider = (providerId: string) =>
    accounts.find((a) => a.provider === providerId) ?? null;

  return (
    <div className="space-y-8">
      {toast && <StatusToast message={toast.message} type={toast.type} />}

      {/* Page Header */}
      <PageHeader
        title="Connected Accounts"
        description="Link external developer platforms to automatically pull in verifiable public evidence for your skills."
      >
        <Badge variant="outline" className="text-xs">
          Public Data Only
        </Badge>
      </PageHeader>

      {/* Info Card */}
      <Card className="border-indigo-100 bg-indigo-50/40 dark:border-indigo-950 dark:bg-indigo-950/30">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-indigo-100 p-2 text-indigo-700 shrink-0 dark:bg-indigo-900/60 dark:text-indigo-300">
              <Link2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-indigo-950 dark:text-indigo-200">
                Public Evidence Only
              </h4>
              <p className="text-xs text-indigo-800 dark:text-indigo-300 leading-relaxed max-w-3xl">
                SkillProof only reads your publicly visible data — public repositories, profile information, live Vercel deployments, and public Behance portfolios.
                No private repository access, no organization data, and no write permissions are ever requested.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Provider Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-56 rounded-2xl bg-slate-100 animate-pulse dark:bg-slate-800"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SUPPORTED_PROVIDERS.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              connectedAccount={getConnectedAccountForProvider(provider.id)}
              onSync={handleSync}
              onDisconnect={handleDisconnect}
              onConnectVercelUrl={handleConnectVercelUrl}
              onConnectBehanceUrl={handleConnectBehanceUrl}
            />
          ))}
        </div>
      )}
    </div>
  );
}
