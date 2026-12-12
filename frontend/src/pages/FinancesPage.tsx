import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Lock, Store, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { formatDateTime, formatUsd } from "../lib/format";
import { usePreferences } from "../lib/PreferencesContext";
import type { FinancesSummary } from "../lib/types";
import { OrderStatusBadge } from "../components/StatusBadge";
import { AnimatedPage, EmptyState, LoadingSpinner, SectionHeading, StatCard } from "../components/UiPrimitives";

export function FinancesPage() {
  const { t } = usePreferences();
  const { data, isLoading } = useQuery({
    queryKey: ["my-finances"],
    queryFn: () => apiFetch<FinancesSummary>("/lots/finances"),
  });

  if (isLoading || !data) return <LoadingSpinner />;

  return (
    <AnimatedPage className="space-y-6">
      <SectionHeading
        eyebrow={t("Баланс та історія угод", "Balance & ledger")}
        title={t("Фінанси", "Finances")}
        description={t(
          "Зароблені кошти, заморожені суми в Escrow-захисті та історія ваших покупок і продажів",
          "Earned funds, escrow holds, and full transaction ledger"
        )}
        action={
          <Link to="/sales" className="btn-secondary text-xs">
            <Store className="h-4 w-4 text-amber-400" />
            {t("Мої пропозиції", "My offers")} ({data.active_lots_count})
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("Зароблено (Завершено)", "Earned (Completed)")}
          value={formatUsd(data.available_earnings_cents)}
          hint={`${data.completed_sales_count} ${t("успішних продажів", "completed sales")}`}
          icon={<Wallet className="h-5 w-5 text-emerald-400" />}
          tone="emerald"
        />
        <StatCard
          label={t("У резерві (Escrow)", "Held in Escrow")}
          value={formatUsd(data.escrow_earnings_cents)}
          hint={t("Розблокується після підтвердження", "Released upon completion")}
          icon={<Lock className="h-5 w-5 text-amber-400" />}
          tone="accent"
        />
        <StatCard
          label={t("Витрачено на покупки", "Spent on purchases")}
          value={formatUsd(data.total_spent_cents)}
          icon={<ArrowUpRight className="h-5 w-5 text-cyan-400" />}
          tone="cyan"
        />
        <StatCard
          label={t("Активних лотів", "Active offers")}
          value={data.active_lots_count}
          icon={<Store className="h-5 w-5 text-amber-400" />}
        />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">{t("Історія операцій", "Transaction history")}</h2>

        {data.transactions.length === 0 ? (
          <EmptyState
            title={t("Операцій ще не було", "No transactions yet")}
            description={t(
              "Купіть ігровий товар або продайте свою першу пропозицію, щоб побачити фінансову статистику.",
              "Buy an item or complete a sale to see your ledger."
            )}
            action={
              <Link to="/catalog" className="btn-primary">
                {t("Перейти в каталог", "Browse catalog")}
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {data.transactions.map((tx) => {
              const isSale = tx.direction === "sale";
              return (
                <Link
                  key={`${tx.direction}-${tx.id}`}
                  to={`/orders/${tx.id}`}
                  className="card-gamer flex flex-wrap items-center justify-between gap-4 p-4 transition hover:border-amber-500/35"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                        isSale
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
                      }`}
                    >
                      {isSale ? (
                        <ArrowDownLeft className="h-5 w-5" />
                      ) : (
                        <ArrowUpRight className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-amber-400">
                          {tx.order_number}
                        </span>
                        <OrderStatusBadge status={tx.status} />
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-white">{tx.title}</div>
                      <div className="text-xs text-slate-400">
                        {isSale ? t("Продаж", "Sale") : t("Покупка", "Purchase")} ·{" "}
                        {tx.counterparty || "—"} · {formatDateTime(tx.created_at)}
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono text-base font-extrabold tabular-nums">
                    <span className={isSale ? "text-emerald-400" : "text-slate-200"}>
                      {isSale ? `+${formatUsd(tx.net_cents)}` : formatUsd(Math.abs(tx.net_cents))}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </AnimatedPage>
  );
}
