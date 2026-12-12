import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { formatDateTime, formatUsd } from "../lib/format";
import { usePreferences } from "../lib/PreferencesContext";
import type { OrderSummary } from "../lib/types";
import { OrderStatusBadge } from "../components/StatusBadge";
import { AnimatedPage, EmptyState, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

type SimpleFilter = "all" | "awaiting_payment" | "active" | "completed" | "cancelled";

export function MyOrdersPage() {
  const { t } = usePreferences();
  const [filter, setFilter] = useState<SimpleFilter>("all");
  const { data: orders = [], isLoading, error } = useQuery({
    queryKey: ["my-orders"],
    queryFn: () => apiFetch<OrderSummary[]>("/orders/my"),
  });

  const filtered = useMemo(() => {
    if (filter === "all") return orders;
    if (filter === "awaiting_payment") return orders.filter((o) => o.status === "awaiting_payment");
    if (filter === "active") {
      return orders.filter((o) => ["paid", "assigned", "in_progress"].includes(o.status));
    }
    if (filter === "completed") return orders.filter((o) => o.status === "completed");
    return orders.filter((o) => ["cancelled", "refunded"].includes(o.status));
  }, [orders, filter]);

  const filterButtons: { key: SimpleFilter; label: string }[] = [
    { key: "all", label: t("Усі", "All") },
    { key: "awaiting_payment", label: t("Очікують оплати", "Awaiting payment") },
    { key: "active", label: t("Активні", "Active") },
    { key: "completed", label: t("Виконані", "Completed") },
    { key: "cancelled", label: t("Скасовані", "Cancelled") },
  ];

  return (
    <AnimatedPage className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">{t("Мої покупки", "My orders")}</h1>
        <p className="mt-1 text-sm text-slate-400">
          {t(
            "Усі придбані акаунти, валюта, поінти, скіни та замовлені буст-послуги",
            "All purchased accounts, currencies, points, skins, and boost services"
          )}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {filterButtons.map((btn) => (
          <button
            key={btn.key}
            type="button"
            onClick={() => setFilter(btn.key)}
            className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-medium transition ${
              filter === btn.key
                ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                : "border-white/10 bg-surface text-slate-300 hover:border-white/25 hover:text-white"
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {error && (
        <ErrorBanner
          message={
            error instanceof Error
              ? error.message
              : t("Не вдалося завантажити замовлення", "Failed to load orders")
          }
        />
      )}

      {isLoading ? (
        <LoadingSpinner />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t("Замовлень за цим фільтром немає", "No orders matching this filter")}
          description={t(
            "Оберіть іншу вкладку або знайдіть потрібний товар у каталозі.",
            "Try another tab or browse items in the catalog."
          )}
          action={
            <Link to="/catalog" className="btn-primary">
              {t("Відкрити каталог", "Open catalog")}
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => (
            <div
              key={o.id}
              className="card-gamer flex flex-wrap items-center justify-between gap-4 p-5 transition hover:border-amber-500/35"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-sky-400">
                    #{o.order_number}
                  </span>
                  <OrderStatusBadge status={o.status} />
                </div>
                <div className="text-base font-bold text-white">{o.service_title}</div>
                <div className="text-xs text-slate-400">
                  {formatDateTime(o.created_at)}
                  {o.booster_username
                    ? ` · ${t("Продавець", "Seller")}: ${o.booster_username}`
                    : ""}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="w-32 text-right">
                  <div className="font-mono text-base font-bold text-amber-400 tabular-nums">
                    {formatUsd(o.total_price_cents)}
                  </div>
                </div>
                {o.status === "awaiting_payment" && (
                  <Link to={`/checkout/${o.id}`} className="btn-primary min-h-[38px] py-2 text-xs">
                    {t("Оплатити", "Pay")}
                  </Link>
                )}
                <Link to={`/orders/${o.id}`} className="btn-secondary min-h-[38px] py-2 text-xs">
                  {t("Відкрити чат і деталі", "Open chat & details")}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </AnimatedPage>
  );
}
