import { useRef } from "react";
import { clsx, type ClassValue } from "clsx";
import { motion } from "framer-motion";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function AnimatedPage({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function SpotlightCard({
  children,
  className,
  glowColor = "rgba(245, 158, 11, 0.14)",
}: {
  children: React.ReactNode;
  className?: string;
  glowColor?: string;
}) {
  const spotRef = useRef<HTMLDivElement>(null);

  return (
    <div
      onMouseMove={(e) => {
        const el = spotRef.current;
        if (!el) return;
        const rect = e.currentTarget.getBoundingClientRect();
        el.style.background = `radial-gradient(420px circle at ${e.clientX - rect.left}px ${
          e.clientY - rect.top
        }px, ${glowColor}, transparent 65%)`;
      }}
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-surface/95 shadow-card transition-colors duration-200 hover:border-amber-500/35",
        className
      )}
    >
      <div
        ref={spotRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 transition-opacity duration-200 group-hover:opacity-100"
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "accent" | "emerald" | "cyan" | "rose";
}) {
  const toneBorder: Record<string, string> = {
    default: "border-white/[0.08]",
    accent: "border-amber-500/25",
    emerald: "border-emerald-500/25",
    cyan: "border-cyan-500/25",
    rose: "border-rose-500/25",
  };
  const toneValue: Record<string, string> = {
    default: "text-white",
    accent: "text-amber-300",
    emerald: "text-emerald-300",
    cyan: "text-cyan-300",
    rose: "text-rose-300",
  };

  return (
    <div className={cn("card-panel relative overflow-hidden p-5", toneBorder[tone])}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-400">{label}</div>
          <div className={cn("mt-2 text-2xl font-bold tracking-tight tabular-nums", toneValue[tone])}>
            {value}
          </div>
          {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
        </div>
        {icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-elevated text-amber-400">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        {eyebrow && (
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-400">
            {eyebrow}
          </span>
        )}
        <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{title}</h2>
        {description && <p className="text-sm text-slate-400">{description}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function SkeletonCards({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card-panel overflow-hidden p-5">
          <div className="h-3 w-24 animate-pulse rounded bg-white/10" />
          <div className="mt-4 h-5 w-3/4 animate-pulse rounded bg-white/10" />
          <div className="mt-2 h-4 w-full animate-pulse rounded bg-white/5" />
          <div className="mt-6 flex items-center justify-between border-t border-white/5 pt-4">
            <div className="h-6 w-16 animate-pulse rounded bg-white/10" />
            <div className="h-9 w-28 animate-pulse rounded-xl bg-white/10" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoadingSpinner({ label = "Завантаження..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-sm text-slate-400">
      <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary min-h-[34px] py-1.5 text-xs">
          Спробувати знову
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card-panel flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-elevated text-amber-400">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
