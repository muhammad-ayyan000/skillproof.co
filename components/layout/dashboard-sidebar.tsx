"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Sparkles,
  FileCheck2,
  FolderGit2,
  Link2,
  Award,
  User,
  Settings,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DASHBOARD_MAIN_NAV, DASHBOARD_SECONDARY_NAV } from "@/lib/constants/navigation";
import { Badge } from "@/components/ui/badge";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Sparkles,
  FileCheck2,
  FolderGit2,
  Link2,
  Award,
  User,
  Settings,
};

interface DashboardSidebarProps {
  onNavigate?: () => void;
}

import { ThemeToggle } from "@/components/ui/theme-toggle";

export function DashboardSidebar({ onNavigate }: DashboardSidebarProps) {
  const pathname = usePathname();

  const isLinkActive = (href: string, exact?: boolean) => {
    if (exact) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside className="flex h-full w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 px-6 dark:border-slate-800">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 group"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs group-hover:bg-indigo-700 transition-colors">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none">
              SkillProof
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mt-0.5">
              Verification Hub
            </span>
          </div>
        </Link>
        <ThemeToggle className="lg:hidden" />
      </div>

      {/* Navigation Sections */}
      <div className="flex flex-1 flex-col overflow-y-auto px-3 py-4 space-y-6">
        {/* Main Verification Navigation */}
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Core Platform
          </p>
          <div className="mt-2 space-y-1">
            {DASHBOARD_MAIN_NAV.map((item) => {
              const Icon = ICON_MAP[item.iconName] || LayoutDashboard;
              const active = isLinkActive(item.href, item.exact);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-indigo-50/80 text-indigo-600 font-semibold shadow-xs dark:bg-indigo-950/70 dark:text-indigo-400"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      active ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"
                    )}
                  />
                  <span className="flex-1 truncate">{item.title}</span>
                  {item.badge && (
                    <Badge variant={active ? "default" : "secondary"}>
                      {item.badge}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Secondary Navigation */}
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Account & System
          </p>
          <div className="mt-2 space-y-1">
            {DASHBOARD_SECONDARY_NAV.map((item) => {
              const Icon = ICON_MAP[item.iconName] || Settings;
              const active = isLinkActive(item.href, item.exact);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-indigo-50/80 text-indigo-600 font-semibold shadow-xs dark:bg-indigo-950/70 dark:text-indigo-400"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      active ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"
                    )}
                  />
                  <span className="flex-1 truncate">{item.title}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Public Profile Callout Card */}
        <div className="mt-auto px-1">
          <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/50 to-slate-50 p-3.5 text-xs text-slate-600 dark:border-indigo-950 dark:from-indigo-950/40 dark:to-slate-900 dark:text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Public Proof Profile</span>
            </div>
            <p className="mt-1 text-slate-500 text-[11px] leading-relaxed dark:text-slate-400">
              Your verified skills will appear on your public verification badge.
            </p>
            <Link
              href="/dashboard/profile"
              onClick={onNavigate}
              className="mt-2.5 inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <span>View preview</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
