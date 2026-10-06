import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | "default"
    | "secondary"
    | "success"
    | "warning"
    | "info"
    | "outline"
    | "verified"
    | "supported"
    | "pending"
    | "in_review"
    | "unverified"
    | "subtle";
}

function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  const variantStyles: Record<string, string> = {
    default:
      "bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70",
    secondary:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    success:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
    warning:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
    info:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70",
    outline:
      "text-slate-700 border-slate-300 bg-white/80 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300",
    verified:
      "bg-emerald-500/10 text-emerald-700 border-emerald-300 font-semibold dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/80",
    supported:
      "bg-indigo-500/10 text-indigo-700 border-indigo-300 font-semibold dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-700/80",
    pending:
      "bg-amber-500/10 text-amber-700 border-amber-300 font-medium dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700/80",
    in_review:
      "bg-amber-500/10 text-amber-700 border-amber-300 font-medium dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700/80",
    unverified:
      "bg-slate-100 text-slate-600 border-slate-200 font-medium dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700",
    subtle:
      "bg-indigo-50/50 text-indigo-600 border-transparent dark:bg-indigo-950/40 dark:text-indigo-400",
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 select-none",
        variantStyles[variant] || variantStyles.default,
        className
      )}
      {...props}
    />
  );
}

export { Badge };

