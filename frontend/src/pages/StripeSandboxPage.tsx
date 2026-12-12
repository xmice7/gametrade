import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CopyCheck, CreditCard, ShieldCheck, XCircle } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatUsd } from "../lib/format";
import { AnimatedPage, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

interface SandboxSessionInfo {
  session_id: string;
  payment_id: string;
  order_id: string;
  order_number: string;
  amount_cents: number;
  currency: string;
  payment_status: string;
  order_status: string;
}

export function StripeSandboxPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [lastWebhookResult, setLastWebhookResult] = useState<Record<string, unknown> | null>(null);

  const { data: session, isLoading, error, refetch } = useQuery({
    queryKey: ["sandbox-session", sessionId],
    queryFn: () => apiFetch<SandboxSessionInfo>(`/payments/sandbox/session/${sessionId}`),
    enabled: Boolean(sessionId),
  });

  const simulateMutation = useMutation({
    mutationFn: (payload: { action: string; override_amount_cents?: number }) =>
      apiFetch<Record<string, unknown>>(`/payments/sandbox/session/${sessionId}/simulate`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setLastWebhookResult(res);
      refetch();
    },
  });

  if (isLoading) return <LoadingSpinner />;
  if (error || !session) {
    return (
      <ErrorBanner
        message={error instanceof Error ? error.message : "Платіжну сесію не знайдено"}
      />
    );
  }

  return (
    <AnimatedPage className="mx-auto max-w-3xl space-y-6">
      <div className="card-panel space-y-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Stripe Test Mode · HMAC-SHA256 Webhook Simulator
            </div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">Stripe Test Mode (Sandbox)</h1>
            <p className="text-xs text-slate-400">
              Сесія: <span className="font-mono text-slate-300">{session.session_id}</span>
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono text-xs text-slate-400">Замовлення {session.order_number}</div>
            <div className="font-mono text-3xl font-extrabold text-amber-400 tabular-nums">
              {formatUsd(session.amount_cents)}
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[1.15fr_1fr]">
          <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-slate-800 via-slate-900 to-canvas p-5 shadow-glow">
            <div className="flex items-center justify-between">
              <CreditCard className="h-6 w-6 text-amber-400" />
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-amber-300">
                VISA SANDBOX
              </span>
            </div>
            <div className="mt-6 font-mono text-lg font-semibold tracking-[0.2em] text-white">
              4242 •••• •••• 4242
            </div>
            <div className="mt-4 flex justify-between font-mono text-xs text-slate-400">
              <span>TEST CARDHOLDER</span>
              <span>EXP 12/29 · CVC 424</span>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-3 rounded-2xl border border-white/10 bg-canvas/80 p-5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Статус платежу в БД:</span>
              <span className="rounded-md bg-elevated px-2.5 py-1 font-mono text-xs font-bold text-white">
                {session.payment_status}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Статус замовлення в БД:</span>
              <span className="rounded-md bg-elevated px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                {session.order_status}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Оберіть тестовий сценарій (надсилає справжній HMAC-підписаний webhook):
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={simulateMutation.isPending}
              onClick={() => simulateMutation.mutate({ action: "succeed" })}
              className="btn-primary justify-start"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              1. Успішна оплата (4242...4242)
            </button>

            <button
              type="button"
              disabled={simulateMutation.isPending}
              onClick={() => simulateMutation.mutate({ action: "decline" })}
              className="btn-danger justify-start"
            >
              <XCircle className="h-4 w-4 shrink-0" />
              2. Відхилена картка (insufficient_funds)
            </button>

            <button
              type="button"
              disabled={simulateMutation.isPending}
              onClick={() => simulateMutation.mutate({ action: "duplicate" })}
              className="btn-secondary justify-start"
            >
              <CopyCheck className="h-4 w-4 shrink-0 text-cyan-400" />
              3. Повторний webhook (ідемпотентність)
            </button>

            <button
              type="button"
              disabled={simulateMutation.isPending}
              onClick={() =>
                simulateMutation.mutate({
                  action: "mismatch",
                  override_amount_cents: Math.max(100, session.amount_cents - 500),
                })
              }
              className="btn-secondary justify-start"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              4. Невідповідність суми платежу
            </button>
          </div>
        </div>

        {simulateMutation.error && (
          <ErrorBanner
            message={
              simulateMutation.error instanceof Error
                ? simulateMutation.error.message
                : "Помилка симуляції webhook"
            }
          />
        )}

        {lastWebhookResult && (
          <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-canvas p-4">
            <div className="text-xs font-semibold text-emerald-300">Відповідь webhook-обробника:</div>
            <pre className="overflow-x-auto font-mono text-xs text-emerald-300">
              {JSON.stringify(lastWebhookResult, null, 2)}
            </pre>
          </div>
        )}

        <div className="flex flex-wrap justify-between gap-3 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={() => navigate(`/checkout/${session.order_id}`)}
            className="btn-secondary"
          >
            Назад до чекауту
          </button>
          <button
            type="button"
            onClick={() => navigate(`/payment/result?order_id=${session.order_id}`)}
            className="btn-primary"
          >
            Перевірити результат з БД →
          </button>
        </div>
      </div>
    </AnimatedPage>
  );
}
