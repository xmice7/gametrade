import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit3, MessageSquare, Plus, Store, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { formatDateTime, formatUsd } from "../lib/format";
import { usePreferences } from "../lib/PreferencesContext";
import type { LotDetail, OrderSummary } from "../lib/types";
import { OrderStatusBadge } from "../components/StatusBadge";
import { AnimatedPage, EmptyState, LoadingSpinner, SectionHeading } from "../components/UiPrimitives";

export function SalesPage() {
  const queryClient = useQueryClient();
  const { t } = usePreferences();
  const [tab, setTab] = useState<"lots" | "orders">("lots");

  const { data: myLots = [], isLoading: lotsLoading } = useQuery({
    queryKey: ["my-lots"],
    queryFn: () => apiFetch<LotDetail[]>("/lots/my"),
  });

  const { data: saleOrders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["orders", "assigned"],
    queryFn: () => apiFetch<OrderSummary[]>("/orders/assigned"),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, nextActive }: { id: string; nextActive: boolean }) =>
      apiFetch(`/lots/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: nextActive }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-lots"] });
      queryClient.invalidateQueries({ queryKey: ["services"] });
    },
  });

  return (
    <AnimatedPage className="space-y-6">
      <SectionHeading
        eyebrow={t("Кабінет продавця", "Seller center")}
        title={t("Мої продажі та пропозиції", "Sales & my offers")}
        description={t(
          "Керуйте виставленими акаунтами, поінтами, скінами й замовленнями від покупців",
          "Manage your listed accounts, points, skins, and incoming buyer orders"
        )}
        action={
          <Link to="/sell" className="btn-primary text-xs">
            <Plus className="h-4 w-4" />
            {t("Додати пропозицію", "Add offer")}
          </Link>
        }
      />

      <div className="inline-flex gap-1.5 rounded-full border border-white/10 bg-black/75 p-1.5">
        <button
          type="button"
          onClick={() => setTab("lots")}
          className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === "lots" ? "bg-amber-500 text-slate-950 shadow" : "text-slate-300 hover:text-white"
          }`}
        >
          {t("Мої пропозиції", "My offers")} ({myLots.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("orders")}
          className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === "orders"
              ? "bg-amber-500 text-slate-950 shadow"
              : "text-slate-300 hover:text-white"
          }`}
        >
          {t("Вхідні замовлення", "Incoming orders")} ({saleOrders.length})
        </button>
      </div>

      {tab === "lots" ? (
        lotsLoading ? (
          <LoadingSpinner />
        ) : myLots.length === 0 ? (
          <EmptyState
            title={t("У вас ще немає активних пропозицій", "No offers listed yet")}
            description={t(
              "Виставте на продаж ігровий акаунт, Valorant Points, скіни, золото чи послугу.",
              "List your gaming account, points, skins, gold, or boost offer."
            )}
            action={
              <Link to="/sell" className="btn-primary">
                <Plus className="h-4 w-4" />
                {t("Створити першу пропозицію", "Create first offer")}
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {myLots.map((lot) => (
              <div
                key={lot.id}
                className="card-gamer flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-lg border border-white/10 bg-black/70 px-2 py-0.5 font-semibold text-slate-200">
                      {lot.game_name}
                    </span>
                    {lot.category_name && (
                      <span className="text-slate-400">{lot.category_name}</span>
                    )}
                    {lot.auto_delivery && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300">
                        <Zap className="h-3 w-3" />
                        {t("Автовидача", "Auto-delivery")}
                      </span>
                    )}
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                        lot.is_active
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-700/40 text-slate-400"
                      }`}
                    >
                      {lot.is_active ? t("Активне", "Active") : t("Приховано", "Hidden")}
                    </span>
                  </div>
                  <div className="truncate text-base font-bold text-white">{lot.title}</div>
                  <div className="text-xs text-slate-400">
                    {t("Наявність:", "Stock:")}{" "}
                    <strong className="text-slate-200">{lot.stock_quantity ?? 0} шт.</strong> ·{" "}
                    {t("Продажів:", "Orders:")} {lot.orders_count}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">
                      {t("Ціна за 1 шт.", "Unit price")}
                    </div>
                    <div className="font-mono text-lg font-extrabold text-amber-400 tabular-nums">
                      {formatUsd(lot.price_cents)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      toggleMutation.mutate({ id: lot.id, nextActive: !lot.is_active })
                    }
                    className="btn-secondary min-h-[36px] px-3.5 py-1.5 text-xs"
                  >
                    {lot.is_active ? t("Приховати", "Hide") : t("Активувати", "Activate")}
                  </button>
                  <Link
                    to={`/lots/${lot.id}/edit`}
                    className="btn-primary min-h-[36px] px-4 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {t("Редагувати", "Edit")}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )
      ) : ordersLoading ? (
        <LoadingSpinner />
      ) : saleOrders.length === 0 ? (
        <EmptyState
          title={t("Поки немає замовлень на ваші товари", "No incoming sales yet")}
          description={t(
            "Коли покупець оплатить вашу пропозицію, замовлення з'явиться тут і в Повідомленнях.",
            "When a buyer pays for your offer, the order will appear here."
          )}
          action={
            <Link to="/catalog" className="btn-secondary">
              <Store className="h-4 w-4" />
              {t("Переглянути каталог", "Browse catalog")}
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {saleOrders.map((o) => (
            <Link
              key={o.id}
              to={`/orders/${o.id}`}
              className="card-gamer flex flex-wrap items-center justify-between gap-4 p-5 transition hover:border-amber-500/40"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-amber-400">
                    {o.order_number}
                  </span>
                  <OrderStatusBadge status={o.status} />
                </div>
                <div className="text-base font-bold text-white">{o.service_title}</div>
                <div className="text-xs text-slate-400">
                  {t("Покупець:", "Buyer:")} {o.customer_username || "—"} ·{" "}
                  {formatDateTime(o.created_at)}
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    {t("Ваш дохід", "Your payout")}
                  </div>
                  <div className="font-mono text-lg font-extrabold text-emerald-400 tabular-nums">
                    {formatUsd(
                      o.booster_earnings_cents > 0
                        ? o.booster_earnings_cents
                        : Math.round((o.total_price_cents * o.booster_commission_percent) / 100)
                    )}
                  </div>
                </div>
                <span className="btn-secondary min-h-[36px] px-3.5 py-1.5 text-xs">
                  <MessageSquare className="h-3.5 w-3.5" />
                  {t("Відкрити", "Open")}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </AnimatedPage>
  );
}
