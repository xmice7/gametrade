import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DollarSign, RotateCcw, TrendingUp } from "lucide-react";
import { AdminLayout } from "../components/AdminLayout";
import { ErrorBanner, LoadingSpinner, StatCard } from "../components/UiPrimitives";
import { apiFetch } from "../lib/api";
import { formatDateTime, formatUsd } from "../lib/format";
import type { AuditLog, ReportSummary } from "../lib/types";

export function AdminReportsPage() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const queryParams = new URLSearchParams();
  if (dateFrom) queryParams.set("date_from", new Date(dateFrom).toISOString());
  if (dateTo) queryParams.set("date_to", new Date(dateTo).toISOString());
  const qs = queryParams.toString() ? `?${queryParams.toString()}` : "";

  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "report-summary", qs],
    queryFn: () => apiFetch<ReportSummary>(`/admin/reports/summary${qs}`),
  });

  const { data: logs } = useQuery({
    queryKey: ["admin", "audit-logs"],
    queryFn: () => apiFetch<AuditLog[]>("/admin/audit-logs?limit=50"),
  });

  return (
    <AdminLayout
      title="Звіти та журнал аудиту"
      subtitle="Фінансова аналітика за обраний період і трасування критичних подій безпеки."
    >
      <div className="card-panel flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="mb-1.5 block text-xs text-slate-400">Дата від</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="input-field text-sm"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs text-slate-400">Дата до</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="input-field text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setDateFrom("");
            setDateTo("");
          }}
          className="btn-secondary min-h-[42px] text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Скинути період
        </button>
      </div>

      {isLoading && <LoadingSpinner label="Формування звіту..." />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {report && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Валові надходження"
            value={formatUsd(report.gross_revenue_cents)}
            icon={<DollarSign className="h-5 w-5" />}
            tone="accent"
          />
          <StatCard
            label="Повернення коштів"
            value={formatUsd(report.refunded_cents)}
            icon={<RotateCcw className="h-5 w-5 text-rose-400" />}
            tone="rose"
          />
          <StatCard
            label="Чистий дохід"
            value={formatUsd(report.net_revenue_cents)}
            icon={<TrendingUp className="h-5 w-5 text-emerald-400" />}
            tone="emerald"
          />
        </div>
      )}

      <div className="card-panel p-5">
        <h2 className="mb-4 text-base font-bold text-white">
          Журнал аудиту безпеки та дій (останні 50 записів)
        </h2>
        {!logs || logs.length === 0 ? (
          <p className="text-sm text-slate-400">Записів аудиту ще немає.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Час</th>
                  <th className="py-2.5 pr-3">Актор</th>
                  <th className="py-2.5 pr-3">Дія</th>
                  <th className="py-2.5 pr-3">Сутність</th>
                  <th className="py-2.5">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {logs.map((log) => (
                  <tr key={log.id} className="transition hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 text-slate-400">{formatDateTime(log.created_at)}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-200">
                      {log.actor_username ?? "Система"}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-amber-400">
                      {log.action}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      {log.entity_type} ({log.entity_id.slice(0, 8)}...)
                    </td>
                    <td className="py-2.5 font-mono text-slate-500">{log.ip_address ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
