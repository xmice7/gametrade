import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, RefreshCw, XCircle } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatUsd } from "../lib/format";
import type { OrderDetail, Payment } from "../lib/types";
import { OrderStatusBadge, PaymentStatusBadge } from "../components/StatusBadge";
import { AnimatedPage, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

export function PaymentResultPage() {
  const [params] = useSearchParams();
  const orderId = params.get("order_id") || "";

  const {
    data: order,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["order-result", orderId],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["order-payments-result", orderId],
    queryFn: () => apiFetch<Payment[]>(`/payments/order/${orderId}`),
    enabled: Boolean(orderId),
  });

  if (!orderId) {
    return <ErrorBanner message="Відсутній ідентифікатор замовлення в URL." />;
  }
  if (isLoading) return <LoadingSpinner label="Перевірка реального стану в базі даних..." />;
  if (error || !order) {
    return (
      <ErrorBanner
        message={error instanceof Error ? error.message : "Не вдалося отримати статус замовлення"}
      />
    );
  }

  const latestPayment = payments[0];
  const isPaid = ["paid", "assigned", "in_progress", "completed"].includes(order.status);

  return (
    <AnimatedPage className="mx-auto max-w-xl py-4">
      <div className="card-panel space-y-6 p-8 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-elevated">
          {isPaid ? (
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
          ) : order.status === "cancelled" || latestPayment?.status === "failed" ? (
            <XCircle className="h-9 w-9 text-rose-400" />
          ) : (
            <Clock className="h-9 w-9 text-amber-400" />
          )}
        </div>

        <div>
          <h1 className="text-2xl font-bold text-white">
            {isPaid
              ? "Оплата підтверджена сервером"
              : order.status === "awaiting_payment"
              ? "Замовлення очікує підтвердження оплати"
              : "Статус замовлення оновлено"}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Відображено фактичний стан із бази даних (URL-параметри редіректу не змінюють статус).
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-white/10 bg-canvas/90 p-5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Замовлення</span>
            <span className="font-mono font-semibold text-white">{order.order_number}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Сума</span>
            <span className="font-mono text-base font-bold text-amber-400 tabular-nums">
              {formatUsd(order.total_price_cents)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Статус замовлення</span>
            <OrderStatusBadge status={order.status} />
          </div>
          {latestPayment && (
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Останній платіж</span>
              <PaymentStatusBadge status={latestPayment.status} />
            </div>
          )}
          {latestPayment?.failure_reason && (
            <div className="pt-1 text-left text-xs text-rose-300">
              Причина: {latestPayment.failure_reason}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            disabled={isFetching}
            onClick={() => refetch()}
            className="btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Оновити статус
          </button>

          {order.status === "awaiting_payment" && (
            <Link to={`/checkout/${order.id}`} className="btn-primary">
              Повторити оплату
            </Link>
          )}
          <Link to={`/orders/${order.id}`} className="btn-primary">
            Деталі замовлення
          </Link>
        </div>
      </div>
    </AnimatedPage>
  );
}
