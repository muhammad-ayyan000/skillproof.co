"use client";

import { Settings, Shield, Bell, Key, UserCheck, Moon } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { IdentityVerificationCard } from "@/components/identity/identity-verification-card";

export default function SettingsPage() {
  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Settings & Preferences"
        description="Manage your account credentials, verification privacy options, and theme preferences."
      />

      <div className="space-y-6">
        {/* Appearance & Theme */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Moon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <CardTitle className="text-base">Appearance & Theme</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Customize how SkillProof looks on your device. Choose between light, dark, or system preference.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-xl border border-slate-100 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/40">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Interface Theme</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Select your preferred color scheme across all dashboard pages.
                </p>
              </div>
              <ThemeToggle variant="segmented" />
            </div>
          </CardContent>
        </Card>

        {/* Account Details */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-indigo-600" />
              <CardTitle className="text-base">Account Security</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Manage your login email and security preferences.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              defaultValue="jane@example.com"
              disabled
              helperText="Contact support to change primary verification email."
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="New Password"
                type="password"
                placeholder="••••••••"
              />
              <Input
                label="Confirm Password"
                type="password"
                placeholder="••••••••"
              />
            </div>
          </CardContent>
          <CardFooter className="pt-2 border-t border-slate-100 flex justify-end dark:border-slate-800">
            <Button variant="primary" size="sm" className="text-xs">
              Update Password
            </Button>
          </CardFooter>
        </Card>

        {/* Identity Verification (Persona) */}
        <IdentityVerificationCard />

        {/* Verification Privacy */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <CardTitle className="text-base">Verification Privacy</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Control which skills and evidence artifacts are publicly visible.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                defaultChecked
                className="h-4 w-4 rounded-sm border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <div>
                <span className="font-medium text-xs text-slate-800 dark:text-slate-200">
                  Allow public discovery of verified skill badges
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Enables external recruiters and viewers to verify credentials via public URL.
                </p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                defaultChecked
                className="h-4 w-4 rounded-sm border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <div>
                <span className="font-medium text-xs text-slate-800 dark:text-slate-200">
                  Include repository links in verification audit trail
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Allows viewers to see the exact open source evidence backing your rating.
                </p>
              </div>
            </label>
          </CardContent>
          <CardFooter className="pt-2 border-t border-slate-100 flex justify-end dark:border-slate-800">
            <Button variant="outline" size="sm" className="text-xs">
              Save Privacy Settings
            </Button>
          </CardFooter>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <CardTitle className="text-base">Notification Preferences</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Choose when SkillProof emails you about audit results and assessments.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                defaultChecked
                className="h-4 w-4 rounded-sm border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <div>
                <span className="font-medium text-xs text-slate-800 dark:text-slate-200">
                  Skill verification status updates
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Notify me when an evidence item has been verified or audited.
                </p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                defaultChecked
                className="h-4 w-4 rounded-sm border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <div>
                <span className="font-medium text-xs text-slate-800 dark:text-slate-200">
                  New benchmark and assessment releases
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Alert me when new challenges matching my skill matrix become available.
                </p>
              </div>
            </label>
          </CardContent>
          <CardFooter className="pt-2 border-t border-slate-100 flex justify-end dark:border-slate-800">
            <Button variant="outline" size="sm" className="text-xs">
              Save Preferences
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
