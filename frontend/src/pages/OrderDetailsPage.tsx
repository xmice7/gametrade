import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Send,
  ShieldCheck,
  Star,
} from "lucide-react";
import { API_BASE_URL, apiFetch } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { formatDateTime, formatUsd, ORDER_STATUS_META } from "../lib/format";
import { usePreferences } from "../lib/PreferencesContext";
import type { OrderDetail, OrderMessage } from "../lib/types";
import { OrderChatFeed } from "../components/OrderChatFeed";
import { OrderStatusBadge } from "../components/StatusBadge";
import { AnimatedPage, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

const PIPELINE_STEPS = ["awaiting_payment", "paid", "assigned", "in_progress", "completed"];

export function OrderDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user, accessToken } = useAuth();
  const { t } = usePreferences();
  const queryClient = useQueryClient();

  const [chatText, setChatText] = useState("");
  const [progressInput, setProgressInput] = useState(0);
  const [progressNote, setProgressNote] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const isLocalDev =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  const { data: order, isLoading, error } = useQuery({
    queryKey: ["order", id],
    queryFn: () => apiFetch<OrderDetail>(`/orders/${id}`),
    enabled: Boolean(id),
    refetchInterval: isLocalDev ? false : 4000,
  });

  const { data: messages = [] } = useQuery({
    queryKey: ["order-messages", id],
    queryFn: () => apiFetch<OrderMessage[]>(`/orders/${id}/messages`),
    enabled: Boolean(id),
    refetchInterval: isLocalDev ? false : 4000,
  });

  useEffect(() => {
    if (order) setProgressInput(order.progress_percent);
  }, [order?.progress_percent]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, id]);

  useEffect(() => {
    if (!isLocalDev || !id || !accessToken) return;
    const url = `${API_BASE_URL}/orders/${id}/stream?token=${encodeURIComponent(accessToken)}`;
    const es = new EventSource(url);
    es.addEventListener("order_update", () => {
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["order-messages", id] });
    });
    return () => {
      es.close();
    };
  }, [id, accessToken, queryClient, isLocalDev]);

  const sendMsgMutation = useMutation({
    mutationFn: () =>
      apiFetch<OrderMessage>(`/orders/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: chatText }),
      }),
    onSuccess: () => {
      setChatText("");
      queryClient.invalidateQueries({ queryKey: ["order-messages", id] });
      queryClient.invalidateQueries({ queryKey: ["message-threads"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Помилка відправки"),
  });

  const confirmMutation = useMutation({
    mutationFn: () => apiFetch<OrderDetail>(`/orders/${id}/confirm`, { method: "POST" }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["order-messages", id] });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
      queryClient.invalidateQueries({ queryKey: ["message-threads"] });
      queryClient.invalidateQueries({ queryKey: ["finances-summary"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Помилка підтвердження"),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Скасовано покупцем в особистому кабінеті" }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Помилка скасування"),
  });

  const sellerDeliverMutation = useMutation({
    mutationFn: () => apiFetch<OrderDetail>(`/orders/${id}/seller-deliver`, { method: "POST" }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["order-messages", id] });
      queryClient.invalidateQueries({ queryKey: ["orders", "assigned"] });
      queryClient.invalidateQueries({ queryKey: ["message-threads"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Помилка підтвердження"),
  });

  const boosterStatusMutation = useMutation({
    mutationFn: (nextStatus: "in_progress" | "completed") =>
      apiFetch(`/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["order-messages", id] });
      queryClient.invalidateQueries({ queryKey: ["orders", "assigned"] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Помилка зміни статусу"),
  });

  const boosterProgressMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${id}/progress`, {
        method: "PATCH",
        body: JSON.stringify({
          progress_percent: progressInput,
          comment: progressNote.trim() || null,
        }),
      }),
    onSuccess: () => {
      setProgressNote("");
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["order-messages", id] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Помилка прогресу"),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      }),
    onSuccess: () => {
      setReviewComment("");
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["order-messages", id] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Помилка відгуку"),
  });

  if (isLoading) return <LoadingSpinner />;
  if (error || !order) {
    return (
      <ErrorBanner
        message={error instanceof Error ? error.message : t("Замовлення не знайдено", "Order not found")}
      />
    );
  }

  const isBuyer = order.customer_id === user?.id;
  const isSeller = order.booster_id === user?.id;
  const canConfirmEscrow = isBuyer && ["paid", "assigned", "in_progress"].includes(order.status);

  const backLink =
    user?.role === "administrator" ? "/admin/orders" : isSeller ? "/sales" : "/orders";

  const activeIdx = PIPELINE_STEPS.indexOf(order.status);

  const onSendMessage = (e: FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    sendMsgMutation.mutate();
  };

  return (
    <AnimatedPage className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={backLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("Назад", "Back")}
          </Link>
          <span className="font-mono text-sm font-bold text-sky-400">#{order.order_number}</span>
          <OrderStatusBadge status={order.status} />
        </div>
        <div className="font-mono text-2xl font-extrabold text-amber-400 tabular-nums">
          {formatUsd(order.total_price_cents)}
        </div>
      </div>

      {actionError && <ErrorBanner message={actionError} />}

      {activeIdx >= 0 && (
        <div className="card-gamer px-4 py-3">
          <div className="grid gap-2 sm:grid-cols-5">
            {PIPELINE_STEPS.map((st, idx) => {
              const reached = idx <= activeIdx;
              const current = idx === activeIdx;
              return (
                <div
                  key={st}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-center text-xs font-semibold transition ${
                    current
                      ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                      : reached
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                      : "border-white/10 bg-black/50 text-slate-500"
                  }`}
                >
                  {reached && !current && <Check className="h-3.5 w-3.5 shrink-0" />}
                  <span>{ORDER_STATUS_META[st]?.label || st}</span>
                </div>
              );
            })}
          </div>
          {order.status === "in_progress" && order.progress_percent > 0 && (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/70">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-300"
                  style={{ width: `${order.progress_percent}%` }}
                />
              </div>
              <span className="font-mono text-xs font-bold text-amber-400">
                {order.progress_percent}%
              </span>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">

        <div className="space-y-5 lg:col-span-5">

          <div className="card-gamer space-y-3.5 border-amber-500/25 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {t("Що робити далі", "Next step")}
              </span>
              {canConfirmEscrow && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {t("Гарант активний", "Escrow protected")}
                </span>
              )}
            </div>

            {isBuyer && order.status === "awaiting_payment" && (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-300">
                  {t(
                    "Оплатіть замовлення, щоб продавець отримав сповіщення та передав товар або почав виконання.",
                    "Complete payment so the seller can deliver your item or start the order."
                  )}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Link to={`/checkout/${order.id}`} className="btn-primary flex-1 text-xs">
                    <CreditCard className="h-4 w-4" />
                    {t("Оплатити замовлення", "Pay now")}
                  </Link>
                  <button
                    type="button"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate()}
                    className="btn-danger text-xs"
                  >
                    {t("Скасувати", "Cancel")}
                  </button>
                </div>
              </div>
            )}

            {canConfirmEscrow && (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-300">
                  {order.progress_percent >= 100
                    ? t(
                        "Продавець позначив замовлення виконаним! Перевірте товар або результат у чаті та натисніть кнопку нижче, щоб переказати кошти продавцю.",
                        "The seller marked this order as delivered! Check the result in chat and confirm below to release payment."
                      )
                    : t(
                        "Кошти утримуються в гаранті. Натисніть кнопку нижче лише після того, як отримаєте товар і все перевірите.",
                        "Funds are safely held in escrow. Confirm only after you have received and verified everything."
                      )}
                </p>
                <button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {confirmMutation.isPending
                    ? t("Підтвердження...", "Confirming...")
                    : t("Підтвердити виконання замовлення", "Confirm order completion")}
                </button>
              </div>
            )}

            {isSeller && order.status === "assigned" && (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-300">
                  {t(
                    "Покупець оплатив замовлення. Передайте товар у чаті справа та натисніть «Підтвердити виконання».",
                    "Buyer has paid. Deliver in chat on the right and click «Confirm delivery»."
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={boosterStatusMutation.isPending}
                    onClick={() => boosterStatusMutation.mutate("in_progress")}
                    className="btn-secondary flex-1 text-xs"
                  >
                    {t("Взяти в роботу", "Start order")}
                  </button>
                  <button
                    type="button"
                    disabled={sellerDeliverMutation.isPending}
                    onClick={() => sellerDeliverMutation.mutate()}
                    className="btn-primary flex-1 text-xs"
                  >
                    {t("Підтвердити виконання", "Confirm delivery")}
                  </button>
                </div>
              </div>
            )}

            {isSeller && order.status === "in_progress" && order.progress_percent < 100 && (
              <div className="space-y-3">
                <div className="space-y-2 rounded-xl border border-white/10 bg-black/50 p-3">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>{t("Оновити прогрес", "Update progress")}</span>
                    <span className="font-mono font-bold text-amber-400">{progressInput}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={progressInput}
                    onChange={(e) => setProgressInput(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={progressNote}
                      onChange={(e) => setProgressNote(e.target.value)}
                      placeholder={t("Коментар...", "Progress note...")}
                      className="input-field py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={boosterProgressMutation.isPending}
                      onClick={() => boosterProgressMutation.mutate()}
                      className="btn-secondary min-h-[34px] px-3 py-1.5 text-xs"
                    >
                      OK
                    </button>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {t(
                    "Після натискання кнопки замовлення перейде на перевірку покупцю. Кошти зарахуються лише після його підтвердження.",
                    "Clicking below notifies the buyer to verify. Funds will be credited once the buyer confirms."
                  )}
                </p>
                <button
                  type="button"
                  disabled={sellerDeliverMutation.isPending}
                  onClick={() => sellerDeliverMutation.mutate()}
                  className="btn-primary w-full text-xs"
                >
                  {sellerDeliverMutation.isPending
                    ? t("Надсилання...", "Sending...")
                    : t("Підтвердити виконання", "Confirm delivery")}
                </button>
              </div>
            )}

            {isSeller && order.status === "in_progress" && order.progress_percent >= 100 && (
              <div className="space-y-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-xs text-amber-100">
                <div className="font-bold text-amber-300">
                  {t("Очікується підтвердження від покупця", "Waiting for buyer confirmation")}
                </div>
                <p className="leading-relaxed text-slate-300">
                  {t(
                    "Ви позначили замовлення виконаним. Кошти зараз у гаранті і надійдуть на ваш баланс одразу після того, як покупець натисне «Підтвердити виконання замовлення».",
                    "You marked this order delivered. Funds stay in escrow until the buyer confirms completion."
                  )}
                </p>
              </div>
            )}

            {order.status === "completed" && (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {t(
                    "Замовлення успішно виконано, кошти переказано продавцю.",
                    "Order completed and funds released to the seller."
                  )}
                </span>
              </div>
            )}

            {order.status === "cancelled" && (
              <p className="text-xs text-slate-400">
                {t("Замовлення скасовано.", "Order was cancelled.")}
              </p>
            )}

            {order.status === "refunded" && (
              <p className="text-xs text-slate-400">
                {t("Кошти повернуто покупцю.", "Payment refunded to buyer.")}
              </p>
            )}
          </div>

          {isBuyer && order.status === "completed" && !order.has_review && (
            <div className="card-gamer space-y-3 p-5">
              <h2 className="text-sm font-bold text-white">
                {t("Оцініть угоду та залиште відгук", "Rate seller & leave a review")}
              </h2>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="cursor-pointer rounded p-1 transition hover:bg-white/10"
                    aria-label={`${t("Оцінка", "Rating")} ${star}`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= reviewRating ? "fill-amber-400 text-amber-400" : "text-slate-600"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={t("Все пройшло швидко та чітко...", "Share your feedback...")}
                className="input-field text-xs"
              />
              <button
                type="button"
                disabled={reviewMutation.isPending || reviewComment.trim().length < 3}
                onClick={() => reviewMutation.mutate()}
                className="btn-primary w-full text-xs"
              >
                {reviewMutation.isPending
                  ? t("Публікація...", "Publishing...")
                  : t("Опублікувати відгук", "Submit review")}
              </button>
            </div>
          )}

          <div className="card-gamer space-y-4 p-5">
            <div>
              <h1 className="text-lg font-bold text-white">{order.service_title}</h1>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                <span>
                  {t("Покупець", "Buyer")}:{" "}
                  <strong className="text-sky-400">{order.customer_username}</strong>
                </span>
                <span>
                  {t("Продавець", "Seller")}:{" "}
                  <strong className="text-sky-400">
                    {order.booster_username || t("очікується", "pending")}
                  </strong>
                </span>
              </div>
            </div>

            {isSeller && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300">
                {t("Ваш дохід", "Your payout")} ({order.booster_commission_percent}%):{" "}
                <strong className="font-mono">
                  {formatUsd(
                    order.status === "completed"
                      ? order.booster_earnings_cents
                      : Math.round((order.total_price_cents * order.booster_commission_percent) / 100)
                  )}
                </strong>
              </div>
            )}

            {order.snapshot?.price_breakdown_json.items &&
              order.snapshot.price_breakdown_json.items.length > 0 && (
                <div className="space-y-1.5 border-t border-white/10 pt-3 text-xs">
                  {order.snapshot.price_breakdown_json.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-2 text-slate-300">
                      <span>{it.label}</span>
                      <span className="font-mono tabular-nums">{formatUsd(it.amount_cents)}</span>
                    </div>
                  ))}
                  <div className="flex items-center gap-1.5 pt-1 text-[11px] text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    {t("Орієнтовний час", "Est. delivery")}: ~{order.snapshot.estimated_hours}{" "}
                    {t("год", "h")}
                  </div>
                </div>
              )}

            {order.customer_comment && (
              <div className="rounded-xl border border-white/10 bg-black/50 p-3 text-xs text-slate-300">
                <strong className="text-white">{t("Коментар", "Note")}:</strong>{" "}
                {order.customer_comment}
              </div>
            )}
          </div>

          {(order.credentials || order.has_credentials_stored) && (
            <div className="card-gamer space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Lock className="h-4 w-4 text-amber-400" />
                  {t("Дані ігрового акаунту", "Game account credentials")}
                </div>
                {order.credentials?.game_password && (
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-amber-400 hover:underline"
                  >
                    {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPass ? t("Сховати", "Hide") : t("Показати", "Show")}
                  </button>
                )}
              </div>
              {order.credentials ? (
                <div className="grid gap-2 rounded-xl border border-amber-500/25 bg-black/60 p-3 text-xs">
                  <div>
                    <span className="text-slate-500">{t("Сервер", "Region")}:</span>{" "}
                    <strong className="text-slate-100">{order.credentials.server_region}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t("Логін", "Login")}:</span>{" "}
                    <strong className="font-mono text-slate-100">
                      {order.credentials.game_login}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t("Пароль", "Password")}:</span>{" "}
                    <strong className="font-mono text-slate-100">
                      {showPass ? order.credentials.game_password : "••••••••••••"}
                    </strong>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  {["completed", "cancelled", "refunded"].includes(order.status)
                    ? t(
                        "Облікові дані автоматично видалено після завершення угоди.",
                        "Credentials automatically wiped after order completion."
                      )
                    : t(
                        "Дані надійно зашифровані та доступні лише учасникам угоди.",
                        "Credentials encrypted and accessible only to order participants."
                      )}
                </p>
              )}
            </div>
          )}

          <details className="card-gamer group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-slate-400 hover:text-white">
              <span>{t("Історія подій замовлення", "Order event history")}</span>
              <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
            </summary>
            <div className="mt-3 space-y-2">
              {order.status_history.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">
                      {h.from_status
                        ? `${ORDER_STATUS_META[h.from_status]?.label || h.from_status} → `
                        : ""}
                      {ORDER_STATUS_META[h.to_status]?.label || h.to_status}
                    </span>
                    {h.comment && <span className="ml-2 text-slate-400">({h.comment})</span>}
                  </div>
                  <span className="text-[11px] text-slate-500">{formatDateTime(h.created_at)}</span>
                </div>
              ))}
            </div>
          </details>
        </div>

        <aside className="card-gamer flex h-[640px] flex-col p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">
                {t("Чат із", "Chat with")}{" "}
                <span className="text-sky-400">
                  {isBuyer
                    ? order.booster_username || t("продавцем", "seller")
                    : order.customer_username || t("покупцем", "buyer")}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                {t("Тут відображаються всі системні сповіщення та переписка", "System alerts and order messages appear here")}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {t("Онлайн", "Live")}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto pr-1">
            <OrderChatFeed
              messages={messages}
              currentUserId={user?.id}
              orderId={order.id}
              buyerUsername={order.customer_username}
              sellerUsername={order.booster_username}
            />
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={onSendMessage} className="mt-4 flex gap-2 border-t border-white/10 pt-3">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={t("Написати повідомлення...", "Write a message...")}
              className="input-field py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={sendMsgMutation.isPending || !chatText.trim()}
              className="btn-primary min-h-[42px] px-4 py-2"
              aria-label={t("Надіслати", "Send")}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </aside>
      </div>
    </AnimatedPage>
  );
}
