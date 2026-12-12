import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AdminLayout } from "../components/AdminLayout";
import { OrderStatusBadge } from "../components/StatusBadge";
import { ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";
import { apiFetch } from "../lib/api";
import { formatDateTime, formatUsd } from "../lib/format";
import type { OrderSummary, UserPublic } from "../lib/types";

const STATUS_FILTERS = [
  { value: "", label: "Усі" },
  { value: "awaiting_payment", label: "Очікує оплати" },
  { value: "paid", label: "Оплачено" },
  { value: "assigned", label: "Призначено" },
  { value: "in_progress", label: "У роботі" },
  { value: "completed", label: "Виконано" },
  { value: "cancelled", label: "Скасовано" },
  { value: "refunded", label: "Повернуто" },
];

export function AdminOrdersPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedBoosters, setSelectedBoosters] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const { data: orders, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "orders", statusFilter],
    queryFn: () =>
      apiFetch<OrderSummary[]>(
        `/admin/orders${statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ""}`
      ),
  });

  const { data: boosters } = useQuery({
    queryKey: ["admin", "boosters"],
    queryFn: () => apiFetch<UserPublic[]>("/admin/boosters"),
  });

  const assignMutation = useMutation({
    mutationFn: ({ orderId, boosterId }: { orderId: string; boosterId: string }) =>
      apiFetch(`/admin/orders/${orderId}/assign`, {
        method: "POST",
        body: JSON.stringify({ booster_id: boosterId }),
      }),
    onSuccess: () => {
      setMessage("Виконавця успішно призначено на замовлення.");
      qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      qc.invalidateQueries({ queryKey: ["admin", "report-summary"] });
    },
  });

  return (
    <AdminLayout
      title="Управління замовленнями"
      subtitle="Фільтрація за статусом життєвого циклу та призначення виконавців."
    >
      <div className="card-panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st.value}
              type="button"
              onClick={() => setStatusFilter(st.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === st.value
                  ? "bg-amber-500 text-slate-950"
                  : "border border-white/10 bg-elevated text-slate-300 hover:text-white"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
        {message && <span className="text-xs font-medium text-emerald-300">{message}</span>}
      </div>

      {assignMutation.isError && (
        <ErrorBanner message={(assignMutation.error as Error).message} />
      )}
      {isLoading && <LoadingSpinner label="Завантаження замовлень..." />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {orders && (
        <div className="card-panel overflow-x-auto p-4">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2.5 pr-4">Замовлення</th>
                <th className="py-2.5 pr-4">Послуга</th>
                <th className="py-2.5 pr-4">Статус</th>
                <th className="py-2.5 pr-4">Сума</th>
                <th className="py-2.5 pr-4">Створено</th>
                <th className="py-2.5">Призначення виконавця</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {orders.map((order) => {
                const chosen = selectedBoosters[order.id] ?? order.booster_id ?? "";
                const canAssign = order.status === "paid" || order.status === "assigned";
                return (
                  <tr key={order.id} className="transition hover:bg-white/[0.02]">
                    <td className="py-3 pr-4">
                      <Link
                        to={`/orders/${order.id}`}
                        className="font-mono text-xs font-bold text-amber-400 hover:underline"
                      >
                        {order.order_number}
                      </Link>
                      {order.booster_username && (
                        <div className="mt-0.5 text-xs text-slate-400">
                          Бустер: {order.booster_username}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-white">{order.service_title}</div>
                      <div className="text-xs text-slate-400">
                        Замовник: {order.customer_username ?? "—"}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="py-3 pr-4 font-mono font-bold text-white tabular-nums">
                      {formatUsd(order.total_price_cents)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-400">
                      {formatDateTime(order.created_at)}
                    </td>
                    <td className="py-3">
                      {canAssign ? (
                        <div className="flex items-center gap-2">
                          <select
                            value={chosen}
                            onChange={(e) =>
                              setSelectedBoosters((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            className="input-field py-1.5 text-xs"
                          >
                            <option value="">Оберіть бустера...</option>
                            {boosters?.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.username}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!chosen || assignMutation.isPending}
                            onClick={() =>
                              assignMutation.mutate({ orderId: order.id, boosterId: chosen })
                            }
                            className="btn-primary min-h-[34px] py-1 text-xs"
                          >
                            Призначити
                          </button>
                        </div>
                      ) : (
                        <Link
                          to={`/orders/${order.id}`}
                          className="text-xs font-medium text-slate-400 hover:text-amber-300"
                        >
                          Деталі →
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
