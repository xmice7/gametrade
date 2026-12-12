import { ORDER_STATUS_META, PAYMENT_STATUS_META } from "../lib/format";

const DOT_COLOR: Record<string, string> = {
  awaiting_payment: "bg-amber-400",
  paid: "bg-sky-400",
  assigned: "bg-indigo-400",
  in_progress: "bg-cyan-400 animate-pulse",
  completed: "bg-emerald-400",
  cancelled: "bg-slate-400",
  refunded: "bg-rose-400",
  succeeded: "bg-emerald-400",
  pending: "bg-amber-400",
  pending_manual: "bg-amber-400",
  failed: "bg-rose-400",
};

export function OrderStatusBadge({ status }: { status: string }) {
  const meta = ORDER_STATUS_META[status] || {
    label: status,
    className: "border-white/10 bg-elevated text-slate-300",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${meta.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_COLOR[status] || "bg-slate-400"}`} />
      {meta.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const meta = PAYMENT_STATUS_META[status] || {
    label: status,
    className: "border-white/10 bg-elevated text-slate-300",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${meta.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_COLOR[status] || "bg-slate-400"}`} />
      {meta.label}
    </span>
  );
}
