import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function LandingFooter() {
  return (
    <footer className="border-t border-slate-200 bg-slate-900 text-slate-400 dark:border-slate-800">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {/* Brand Col */}
          <div className="space-y-4 md:col-span-1">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <span className="text-lg font-bold text-white tracking-tight">
                SkillProof
              </span>
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed">
              The modern trust and verification platform. Don&apos;t just claim a skill. Prove it with real evidence.
            </p>
            <div className="pt-1 text-xs text-slate-500">
              <span>Official website: </span>
              <a
                href="https://skiillproof.com"
                className="font-mono text-slate-400 hover:text-indigo-400 transition-colors"
                rel="canonical"
              >
                skiillproof.com
              </a>
            </div>
          </div>

          {/* Verification */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Verification Platform
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link href="/dashboard/skills" className="hover:text-white transition-colors">
                  Skill Taxonomy
                </Link>
              </li>
              <li>
                <Link href="/dashboard/evidence" className="hover:text-white transition-colors">
                  Evidence Engine
                </Link>
              </li>
              <li>
                <Link href="/dashboard/assessments" className="hover:text-white transition-colors">
                  Practical Assessments
                </Link>
              </li>
              <li>
                <Link href="/dashboard/certificates" className="hover:text-white transition-colors">
                  Verifiable Credentials
                </Link>
              </li>
            </ul>
          </div>

          {/* Ecosystem */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Ecosystem
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link href="/dashboard/connected-accounts" className="hover:text-white transition-colors">
                  Connected Accounts
                </Link>
              </li>
              <li>
                <span className="text-slate-500">GitHub Verification</span>
              </li>
              <li>
                <span className="text-slate-500">LinkedIn Credentials</span>
              </li>
              <li>
                <span className="text-slate-500">Portfolio Proofs</span>
              </li>
            </ul>
          </div>

          {/* Product & Access */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Get Started
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link href="/login" className="hover:text-white transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-white transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-white transition-colors">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-slate-800 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} SkillProof Technologies. All rights reserved.</p>
          <p className="flex items-center gap-3">
            <span>Official Domain: <span className="font-mono text-slate-400">skiillproof.com</span></span>
            <span>•</span>
            <span>Evidence-Based Skill Verification</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
