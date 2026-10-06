"use client";

import * as React from "react";
import Link from "next/link";
import {
  Menu,
  Bell,
  Search,
  ChevronDown,
  LogOut,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { signOut } from "@/lib/actions/auth";
import type { DashboardUser } from "./dashboard-shell";

interface DashboardHeaderProps {
  onToggleMobileNav?: () => void;
  user?: DashboardUser;
}

/** Derive a short display name from an email address. */
function displayNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? email;
  // Turn "jane.developer" -> "Jane Developer", "janed" -> "Janed"
  return local
    .replace(/[._-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 30);
}

/** Derive initials for the avatar from an email address. */
function initialsFromEmail(email: string): string {
  const name = displayNameFromEmail(email);
  const parts = name.trim().split(" ").filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0]?.[0] ?? "U").toUpperCase();
}

import { ThemeToggle } from "@/components/ui/theme-toggle";

export function DashboardHeader({ onToggleMobileNav, user }: DashboardHeaderProps) {
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  // Derive display strings from real user data
  const displayName = user?.full_name
    ? user.full_name
    : user?.email
    ? displayNameFromEmail(user.email)
    : "User";
  const displayEmail = user?.email ?? "";

  // Derive initials dynamically from the name
  const initials = React.useMemo(() => {
    const nameToUse = user?.full_name || displayName;
    const parts = nameToUse.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0]?.[0] ?? "U").toUpperCase();
  }, [user?.full_name, displayName]);

  // Close dropdown when clicking outside
  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    if (userMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [userMenuOpen]);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex items-center gap-3">
        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={onToggleMobileNav}
          className="inline-flex lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Global Search placeholder */}
        <div className="relative hidden sm:block w-72 lg:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Search skills, evidence, assessments..."
            disabled
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-4 text-xs text-slate-600 placeholder:text-slate-400 cursor-not-allowed focus:outline-none dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        {/* Platform status badge (truthful, non-misleading) */}
        <div className="hidden sm:flex items-center gap-1.5">
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-[11px] font-medium border-slate-200 text-slate-700 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
            <span>Evidence-First Platform</span>
          </Badge>
        </div>

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Notifications placeholder */}
        <button
          type="button"
          className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white dark:ring-slate-900" />
        </button>

        {/* User profile area */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            aria-expanded={userMenuOpen}
            aria-haspopup="true"
            className="flex items-center gap-2.5 rounded-lg p-1 text-left hover:bg-slate-50 transition-colors dark:hover:bg-slate-800/80"
          >
            <Avatar fallbackText={initials} size="sm" />
            <div className="hidden md:flex flex-col">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                {displayName}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 leading-tight max-w-[140px] truncate">
                {displayEmail}
              </span>
            </div>
            <ChevronDown className="hidden md:block h-3.5 w-3.5 text-slate-400" />
          </button>

          {/* Dropdown menu */}
          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg ring-1 ring-black/5 z-50 dark:border-slate-800 dark:bg-slate-900 dark:ring-slate-800">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{displayName}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{displayEmail}</p>
              </div>

              <div className="py-1">
                <Link
                  href="/dashboard/profile"
                  onClick={() => setUserMenuOpen(false)}
                  className="block px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  View Profile
                </Link>
                <Link
                  href="/dashboard/settings"
                  onClick={() => setUserMenuOpen(false)}
                  className="block px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Account Settings
                </Link>
                <Link
                  href="/dashboard/connected-accounts"
                  onClick={() => setUserMenuOpen(false)}
                  className="block px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Connected Accounts
                </Link>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-1">
                {/* Real sign-out — calls the Server Action which invalidates the session */}
                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
