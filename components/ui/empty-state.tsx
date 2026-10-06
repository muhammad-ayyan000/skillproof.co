"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";
import { Button } from "./button";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  description: string;
  whyItMatters?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  secondaryActionLabel?: string;
  secondaryActionHref?: string;
  onSecondaryAction?: () => void;
  badge?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  whyItMatters,
  actionLabel,
  onAction,
  actionHref,
  secondaryActionLabel,
  secondaryActionHref,
  onSecondaryAction,
  badge,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40",
        className
      )}
      {...props}
    >
      {icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-8 ring-indigo-50/50 dark:bg-indigo-950/60 dark:text-indigo-400 dark:ring-indigo-950/40">
          {icon}
        </div>
      )}

      {badge && (
        <span className="mb-2.5 inline-flex items-center rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {badge}
        </span>
      )}

      <h3 className="text-lg font-bold text-slate-900 tracking-tight dark:text-slate-100">{title}</h3>
      <p className="mt-1.5 max-w-lg text-sm text-slate-600 leading-relaxed dark:text-slate-400">
        {description}
      </p>

      {whyItMatters && (
        <div className="mt-3.5 max-w-md rounded-lg border border-indigo-100 bg-indigo-50/50 px-3.5 py-2 text-left text-xs text-indigo-900 dark:border-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-300">
          <span className="font-semibold text-indigo-700 dark:text-indigo-400">Why this matters: </span>
          {whyItMatters}
        </div>
      )}

      {(actionLabel || secondaryActionLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel &&
            (actionHref ? (
              <Link href={actionHref}>
                <Button variant="primary" size="md" className="gap-1.5">
                  {actionLabel}
                </Button>
              </Link>
            ) : (
              <Button variant="primary" size="md" onClick={onAction} className="gap-1.5">
                {actionLabel}
              </Button>
            ))}
          {secondaryActionLabel &&
            (secondaryActionHref ? (
              <Link href={secondaryActionHref}>
                <Button variant="outline" size="md">
                  {secondaryActionLabel}
                </Button>
              </Link>
            ) : (
              <Button variant="outline" size="md" onClick={onSecondaryAction}>
                {secondaryActionLabel}
              </Button>
            ))}
        </div>
      )}
    </div>
  );
}
