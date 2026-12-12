import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Clock, DollarSign, ShoppingBag, Users } from "lucide-react";
import { AdminLayout } from "../components/AdminLayout";
import { ErrorBanner, LoadingSpinner, StatCard } from "../components/UiPrimitives";
import { OrderStatusBadge } from "../components/StatusBadge";
import { apiFetch } from "../lib/api";
import { formatUsd } from "../lib/format";
import type { OrderSummary, ReportSummary } from "../lib/types";

export function AdminDashboardPage() {
  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "report-summary"],
    queryFn: () => apiFetch<ReportSummary>("/admin/reports/summary"),
  });

  const { data: recentOrders } = useQuery({
    queryKey: ["admin", "orders", "paid"],
    queryFn: () => apiFetch<OrderSummary[]>("/admin/orders?status=paid"),
  });

  const maxStatusCount = report
    ? Math.max(1, ...Object.values(report.orders_by_status))
    : 1;
  const maxServiceRev = report?.top_services.length
    ? Math.max(1, ...report.top_services.map((s) => s.revenue_cents))
    : 1;

  return (
    <AdminLayout
      title="Панель адміністратора"
      subtitle="Оперативна аналітика замовлень, фінансових потоків і черги призначень."
    >
      {isLoading && <LoadingSpinner label="Завантаження статистики..." />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Валовий дохід"
              value={formatUsd(report.gross_revenue_cents)}
              hint={`Чистий: ${formatUsd(report.net_revenue_cents)}`}
              icon={<DollarSign className="h-5 w-5" />}
              tone="accent"
            />
            <StatCard
              label="Усього замовлень"
              value={report.total_orders}
              hint={`Повернення: ${formatUsd(report.refunded_cents)}`}
              icon={<ShoppingBag className="h-5 w-5 text-cyan-400" />}
              tone="cyan"
            />
            <StatCard
              label="Середній час виконання"
              value={`${report.avg_completion_hours} год`}
              hint="За завершеними замовленнями"
              icon={<Clock className="h-5 w-5 text-emerald-400" />}
              tone="emerald"
            />
            <StatCard
              label="Активних користувачів"
              value={report.active_users}
              hint="Усі 4 ролі в системі"
              icon={<Users className="h-5 w-5" />}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <div className="card-panel p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Розподіл за статусами</h2>
                <Link to="/admin/orders" className="text-xs font-semibold text-amber-400 hover:underline">
                  Усі замовлення →
                </Link>
              </div>
              <div className="space-y-3">
                {Object.entries(report.orders_by_status).map(([st, cnt]) => {
                  const pct = Math.round((cnt / maxStatusCount) * 100);
                  return (
                    <div
                      key={st}
                      className="space-y-1.5 rounded-xl border border-white/[0.06] bg-canvas/70 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <OrderStatusBadge status={st} />
                        <span className="font-mono text-sm font-bold text-white tabular-nums">{cnt}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card-panel p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Топ послуг за виручкою</h2>
                <Link to="/admin/services" className="text-xs font-semibold text-amber-400 hover:underline">
                  Каталог та ціни →
                </Link>
              </div>
              {report.top_services.length === 0 ? (
                <p className="text-sm text-slate-400">Поки немає оплачених замовлень.</p>
              ) : (
                <div className="space-y-3">
                  {report.top_services.map((srv) => {
                    const pct = Math.round((srv.revenue_cents / maxServiceRev) * 100);
                    return (
                      <div
                        key={srv.service_id}
                        className="space-y-1.5 rounded-xl border border-white/[0.06] bg-canvas/70 p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-white">{srv.title}</div>
                            <div className="text-xs text-slate-400">{srv.orders_count} зам.</div>
                          </div>
                          <span className="font-mono font-bold text-amber-400 tabular-nums">
                            {formatUsd(srv.revenue_cents)}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                          <div className="h-full rounded-full bg-cyan-400" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="card-panel p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                Оплачені замовлення в черзі на призначення ({recentOrders?.length ?? 0})
              </h2>
              <Link to="/admin/orders" className="btn-secondary min-h-[36px] py-1.5 text-xs">
                Перейти до призначення
              </Link>
            </div>
            {!recentOrders || recentOrders.length === 0 ? (
              <p className="text-sm text-slate-400">Немає замовлень у статусі «Оплачено».</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="py-2.5 pr-4">Номер</th>
                      <th className="py-2.5 pr-4">Послуга</th>
                      <th className="py-2.5 pr-4">Сума</th>
                      <th className="py-2.5">Дія</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {recentOrders.slice(0, 6).map((o) => (
                      <tr key={o.id} className="transition hover:bg-white/[0.02]">
                        <td className="py-3 pr-4 font-mono text-xs text-slate-200">
                          {o.order_number}
                        </td>
                        <td className="py-3 pr-4 font-medium text-white">{o.service_title}</td>
                        <td className="py-3 pr-4 font-mono font-semibold text-amber-400 tabular-nums">
                          {formatUsd(o.total_price_cents)}
                        </td>
                        <td className="py-3">
                          <Link
                            to={`/orders/${o.id}`}
                            className="text-xs font-semibold text-amber-400 hover:underline"
                          >
                            Відкрити →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </AdminLayout>
  );
}
