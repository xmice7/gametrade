import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Building2, Clock, CreditCard, ShieldCheck } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatDateTime, formatUsd } from "../lib/format";
import type { CheckoutResponse, OrderDetail, Payment } from "../lib/types";
import { OrderStatusBadge, PaymentStatusBadge } from "../components/StatusBadge";
import { AnimatedPage, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

export function CheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const [provider, setProvider] = useState<"stripe" | "manual">("stripe");
  const [manualResult, setManualResult] = useState<CheckoutResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const { data: order, isLoading, error } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["order-payments", orderId],
    queryFn: () => apiFetch<Payment[]>(`/payments/order/${orderId}`),
    enabled: Boolean(orderId),
  });

  useEffect(() => {
    if (!order) return;
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(order.expires_at).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [order]);

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiFetch<CheckoutResponse>("/payments/checkout", {
        method: "POST",
        body: JSON.stringify({ order_id: orderId, provider }),
      }),
    onSuccess: (res) => {
      if (res.provider === "stripe" && res.checkout_url) {
        if (res.checkout_url.startsWith("http")) {
          const url = new URL(res.checkout_url);
          if (url.origin === window.location.origin) {
            navigate(url.pathname + url.search);
          } else {
            window.location.href = res.checkout_url;
          }
        } else {
          navigate(res.checkout_url);
        }
      } else {
        setManualResult(res);
      }
    },
  });

  if (isLoading) return <LoadingSpinner />;
  if (error || !order) {
    return (
      <ErrorBanner
        message={error instanceof Error ? error.message : "Замовлення не знайдено"}
      />
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <AnimatedPage className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Крок оплати
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">Оплата замовлення {order.order_number}</h1>
          <p className="mt-1 text-sm text-slate-400">
            Усі фінансові операції виконуються виключно в тестовому (sandbox) режимі
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {order.status !== "awaiting_payment" ? (
        <div className="card-panel space-y-4 p-6">
          <p className="text-sm text-slate-300">
            Це замовлення вже має статус <strong>{order.status}</strong> і не потребує нової оплати.
          </p>
          <Link to={`/orders/${order.id}`} className="btn-primary">
            Перейти до деталей замовлення
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_350px]">
          <div className="space-y-5">
            <div className="card-panel space-y-4 p-6">
              <h2 className="text-base font-bold text-white">Оберіть спосіб тестової оплати</h2>

              <label
                className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition ${
                  provider === "stripe"
                    ? "border-amber-500/70 bg-amber-500/15"
                    : "border-white/10 bg-canvas/80 hover:border-white/25"
                }`}
              >
                <input
                  type="radio"
                  name="provider"
                  checked={provider === "stripe"}
                  onChange={() => {
                    setProvider("stripe");
                    setManualResult(null);
                  }}
                  className="mt-1 accent-amber-500"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <CreditCard className="h-4 w-4 text-amber-400" />
                    Stripe Checkout (Test Mode / Sandbox)
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Тестова платіжна сесія з перевіркою криптографічного підпису webhook
                    (Stripe-Signature) та захистом від повторних подій.
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition ${
                  provider === "manual"
                    ? "border-amber-500/70 bg-amber-500/15"
                    : "border-white/10 bg-canvas/80 hover:border-white/25"
                }`}
              >
                <input
                  type="radio"
                  name="provider"
                  checked={provider === "manual"}
                  onChange={() => setProvider("manual")}
                  className="mt-1 accent-amber-500"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <Building2 className="h-4 w-4 text-cyan-400" />
                    Ручний рахунок (підтвердження адміністратором)
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Альтернативний спосіб: рахунок переходить у статус pending_manual до
                    підтвердження адміністратором у консолі.
                  </p>
                </div>
              </label>

              {checkoutMutation.error && (
                <ErrorBanner
                  message={
                    checkoutMutation.error instanceof Error
                      ? checkoutMutation.error.message
                      : "Помилка створення платіжної сесії"
                  }
                />
              )}

              {manualResult ? (
                <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100">
                  <div className="font-semibold">Тестовий рахунок сформовано</div>
                  <p>{manualResult.instructions}</p>
                  <Link to={`/payment/result?order_id=${order.id}`} className="btn-primary text-xs">
                    Перевірити статус замовлення
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={checkoutMutation.isPending || secondsLeft === 0}
                  onClick={() => checkoutMutation.mutate()}
                  className="btn-primary w-full py-3"
                >
                  {checkoutMutation.isPending
                    ? "Створення сесії..."
                    : provider === "stripe"
                    ? "Перейти до тестової оплати Stripe"
                    : "Сформувати ручний рахунок"}
                </button>
              )}
            </div>

            {payments.length > 0 && (
              <div className="card-panel space-y-3 p-5">
                <h3 className="text-sm font-semibold text-white">Попередні спроби оплати</h3>
                <div className="space-y-2">
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-canvas px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold uppercase text-slate-200">{p.provider}</span> ·{" "}
                        <span className="font-mono text-white">{formatUsd(p.amount_cents)}</span>
                        {p.failure_reason && (
                          <div className="text-rose-300">{p.failure_reason}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <PaymentStatusBadge status={p.status} />
                        <span className="text-slate-500">{formatDateTime(p.created_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <aside className="card-panel h-fit space-y-4 p-6">
            <div className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 text-amber-200">
                <Clock className="h-4 w-4 text-amber-400" />
                Резерв замовлення
              </span>
              <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
              </span>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-400">Послуга</div>
              <div className="font-bold text-white">{order.service_title}</div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3 text-sm">
              <div className="flex justify-between text-slate-400">
                <span>Базова ціна</span>
                <span className="font-mono tabular-nums">{formatUsd(order.snapshot?.base_price_cents)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Модифікатори</span>
                <span className="font-mono tabular-nums">{formatUsd(order.snapshot?.modifiers_total_cents)}</span>
              </div>
              {(order.snapshot?.discount_cents ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Знижка</span>
                  <span className="font-mono tabular-nums">-{formatUsd(order.snapshot?.discount_cents)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/10 pt-3 text-base font-bold text-white">
                <span>До сплати</span>
                <span className="font-mono text-xl text-amber-400 tabular-nums">
                  {formatUsd(order.total_price_cents)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Замовлення перейде у статус Paid тільки після верифікованого webhook.</span>
            </div>
          </aside>
        </div>
      )}
    </AnimatedPage>
  );
}
