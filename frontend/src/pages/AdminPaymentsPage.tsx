import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminLayout } from "../components/AdminLayout";
import { PaymentStatusBadge } from "../components/StatusBadge";
import { ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";
import { apiFetch } from "../lib/api";
import { formatDateTime, formatUsd } from "../lib/format";
import type { Payment, Refund } from "../lib/types";

interface AdminReviewRow {
  id: string;
  order_id: string;
  service_title: string;
  customer_username: string;
  rating: number;
  comment: string;
  created_at: string;
}

export function AdminPaymentsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"payments" | "refunds" | "reviews">("payments");
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null);
  const [refundAmountCents, setRefundAmountCents] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const { data: payments, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "payments"],
    queryFn: () => apiFetch<Payment[]>("/admin/payments"),
  });

  const { data: refunds } = useQuery({
    queryKey: ["admin", "refunds"],
    queryFn: () => apiFetch<Refund[]>("/admin/refunds"),
  });

  const { data: reviews } = useQuery({
    queryKey: ["admin", "reviews"],
    queryFn: () => apiFetch<AdminReviewRow[]>("/admin/reviews"),
  });

  const confirmMutation = useMutation({
    mutationFn: (paymentId: string) =>
      apiFetch(`/admin/payments/${paymentId}/confirm`, {
        method: "POST",
        body: JSON.stringify({ comment: "Підтверджено адміністратором у панелі" }),
      }),
    onSuccess: () => {
      setNotice("Ручний платіж підтверджено.");
      qc.invalidateQueries({ queryKey: ["admin", "payments"] });
      qc.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
  });

  const refundMutation = useMutation({
    mutationFn: ({
      paymentId,
      amountCents,
      reason,
    }: {
      paymentId: string;
      amountCents: number | null;
      reason: string;
    }) =>
      apiFetch(`/admin/payments/${paymentId}/refund`, {
        method: "POST",
        body: JSON.stringify({ amount_cents: amountCents, reason }),
      }),
    onSuccess: () => {
      setNotice("Повернення коштів проведено.");
      setRefundTarget(null);
      setRefundAmountCents("");
      setRefundReason("");
      qc.invalidateQueries({ queryKey: ["admin", "payments"] });
      qc.invalidateQueries({ queryKey: ["admin", "refunds"] });
      qc.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
  });

  const deleteReviewMutation = useMutation({
    mutationFn: (reviewId: string) =>
      apiFetch(`/admin/reviews/${reviewId}`, { method: "DELETE" }),
    onSuccess: () => {
      setNotice("Відгук видалено модератором.");
      qc.invalidateQueries({ queryKey: ["admin", "reviews"] });
    },
  });

  return (
    <AdminLayout
      title="Платежі, повернення та модерація відгуків"
      subtitle="Підтвердження manual-платежів, повне/часткове повернення коштів та контроль відгуків."
    >
      <div className="card-panel flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["payments", "Платежі"],
              ["refunds", "Історія повернень"],
              ["reviews", "Модерація відгуків"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === key
                  ? "bg-amber-500 text-slate-950"
                  : "border border-white/10 bg-elevated text-slate-300 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {notice && <span className="text-xs font-medium text-emerald-300">{notice}</span>}
      </div>

      {isLoading && <LoadingSpinner label="Завантаження фінансових записів..." />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}
      {confirmMutation.isError && <ErrorBanner message={(confirmMutation.error as Error).message} />}
      {refundMutation.isError && <ErrorBanner message={(refundMutation.error as Error).message} />}

      {refundTarget && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            refundMutation.mutate({
              paymentId: refundTarget.id,
              amountCents: refundAmountCents.trim() ? Number(refundAmountCents) : null,
              reason: refundReason,
            });
          }}
          className="card-panel border-rose-500/40 space-y-3 p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Повернення за платежем ({formatUsd(refundTarget.amount_cents)})
            </h2>
            <button
              type="button"
              onClick={() => setRefundTarget(null)}
              className="btn-secondary min-h-[34px] py-1 text-xs"
            >
              Скасувати
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="number"
              min={1}
              max={refundTarget.amount_cents}
              placeholder={`Сума у центах (порожньо = повна ${refundTarget.amount_cents})`}
              value={refundAmountCents}
              onChange={(e) => setRefundAmountCents(e.target.value)}
              className="input-field text-sm"
            />
            <input
              required
              minLength={3}
              placeholder="Причина повернення *"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <button type="submit" disabled={refundMutation.isPending} className="btn-primary text-sm">
            Провести повернення
          </button>
        </form>
      )}

      {tab === "payments" && payments && (
        <div className="card-panel overflow-x-auto p-4">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">Провайдер / ID</th>
                <th className="py-2.5 pr-3">Сума</th>
                <th className="py-2.5 pr-3">Статус</th>
                <th className="py-2.5 pr-3">Дата</th>
                <th className="py-2.5">Дії</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {payments.map((p) => (
                <tr key={p.id} className="transition hover:bg-white/[0.02]">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold uppercase text-white">{p.provider}</div>
                    <div className="font-mono text-xs text-slate-400">{p.id.slice(0, 8)}...</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono font-bold text-amber-400 tabular-nums">
                    {formatUsd(p.amount_cents)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <PaymentStatusBadge status={p.status} />
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-slate-400">
                    {formatDateTime(p.created_at)}
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap gap-2">
                      {p.status === "pending_manual" && (
                        <button
                          type="button"
                          disabled={confirmMutation.isPending}
                          onClick={() => confirmMutation.mutate(p.id)}
                          className="btn-primary min-h-[34px] py-1 text-xs"
                        >
                          Підтвердити
                        </button>
                      )}
                      {(p.status === "succeeded" || p.status === "partially_refunded") && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundTarget(p);
                            setRefundAmountCents("");
                            setRefundReason("");
                          }}
                          className="btn-danger min-h-[34px] py-1 text-xs"
                        >
                          Повернення
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "refunds" && refunds && (
        <div className="card-panel overflow-x-auto p-4">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-3">Сума</th>
                <th className="py-2 pr-3">Причина</th>
                <th className="py-2 pr-3">Статус</th>
                <th className="py-2">Дата</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {refunds.map((rf) => (
                <tr key={rf.id}>
                  <td className="py-2.5 pr-3 font-mono font-bold text-rose-300">
                    {formatUsd(rf.amount_cents)}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-200">{rf.reason}</td>
                  <td className="py-2.5 pr-3 text-xs text-slate-300">{rf.status}</td>
                  <td className="py-2.5 text-xs text-slate-400">{formatDateTime(rf.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "reviews" && reviews && (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="card-panel flex flex-wrap items-start justify-between gap-4 p-4"
            >
              <div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-bold text-white">{rev.customer_username}</span>
                  <span className="text-amber-400">{"★".repeat(rev.rating)}</span>
                  <span className="text-xs text-slate-400">· {rev.service_title}</span>
                </div>
                <p className="mt-1 text-sm text-slate-300">{rev.comment}</p>
                <span className="mt-1 block text-xs text-slate-500">
                  {formatDateTime(rev.created_at)}
                </span>
              </div>
              <button
                type="button"
                disabled={deleteReviewMutation.isPending}
                onClick={() => deleteReviewMutation.mutate(rev.id)}
                className="btn-danger min-h-[34px] py-1 text-xs"
              >
                Видалити
              </button>
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}
