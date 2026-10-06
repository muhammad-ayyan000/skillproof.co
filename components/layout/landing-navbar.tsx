"use client";

import * as React from "react";
import Link from "next/link";
import { ShieldCheck, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";

import { ThemeToggle } from "@/components/ui/theme-toggle";

export function LandingNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm transition-transform group-hover:scale-105">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-bold tracking-tight text-slate-900 leading-none dark:text-slate-100">
              SkillProof
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mt-0.5">
              Trust & Verification
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600 dark:text-slate-300">
          <a
            href="#problem"
            className="transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            The Problem
          </a>
          <a
            href="#how-it-works"
            className="transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            How It Works
          </a>
          <a
            href="#evidence"
            className="transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            Evidence & Verification
          </a>
          <a
            href="#providers"
            className="transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            Ecosystem
          </a>
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-3">
          <ThemeToggle />
          <Link href="/login">
            <Button variant="ghost" size="sm">
              Sign In
            </Button>
          </Link>
          <Link href="/signup">
            <Button variant="primary" size="sm">
              Get Started Free
            </Button>
          </Link>
        </div>

        {/* Mobile Menu Toggle & ThemeToggle */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="inline-flex p-2 rounded-lg text-slate-600 hover:bg-slate-100 focus:outline-none dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-slate-200 bg-white px-4 pt-2 pb-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <nav className="flex flex-col space-y-3 pt-2 text-base font-medium text-slate-700 dark:text-slate-200">
            <a
              href="#problem"
              onClick={() => setMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              The Problem
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              How It Works
            </a>
            <a
              href="#evidence"
              onClick={() => setMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Evidence & Verification
            </a>
            <a
              href="#providers"
              onClick={() => setMobileMenuOpen(false)}
              className="px-2 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Ecosystem
            </a>
          </nav>
          <div className="flex flex-col gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
              <Button variant="outline" className="w-full justify-center">
                Sign In
              </Button>
            </Link>
            <Link href="/signup" onClick={() => setMobileMenuOpen(false)}>
              <Button variant="primary" className="w-full justify-center">
                Get Started Free
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
