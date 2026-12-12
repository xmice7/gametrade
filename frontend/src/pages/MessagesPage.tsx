import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, MessageSquare, Send } from "lucide-react";
import { API_BASE_URL, apiFetch } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { formatUsd } from "../lib/format";
import { usePreferences } from "../lib/PreferencesContext";
import type { MessageThread, OrderMessage } from "../lib/types";
import { OrderChatFeed } from "../components/OrderChatFeed";
import { OrderStatusBadge } from "../components/StatusBadge";
import { AnimatedPage, EmptyState, LoadingSpinner } from "../components/UiPrimitives";

export function MessagesPage() {
  const { user, accessToken } = useAuth();
  const { t } = usePreferences();
  const queryClient = useQueryClient();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const isLocalDev =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  const { data: threads = [], isLoading } = useQuery({
    queryKey: ["message-threads"],
    queryFn: () => apiFetch<MessageThread[]>("/messages/threads"),
    refetchInterval: isLocalDev ? false : 4000,
  });

  useEffect(() => {
    if (!selectedOrderId && threads.length > 0) {
      setSelectedOrderId(threads[0].order_id);
    }
  }, [threads, selectedOrderId]);

  const { data: messages = [] } = useQuery({
    queryKey: ["order-messages", selectedOrderId],
    queryFn: () => apiFetch<OrderMessage[]>(`/orders/${selectedOrderId}/messages`),
    enabled: Boolean(selectedOrderId),
    refetchInterval: isLocalDev ? false : 4000,
  });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedOrderId]);

  useEffect(() => {
    if (!isLocalDev || !selectedOrderId || !accessToken) return;
    const url = `${API_BASE_URL}/orders/${selectedOrderId}/stream?token=${encodeURIComponent(accessToken)}`;
    const es = new EventSource(url);
    es.addEventListener("order_update", () => {
      queryClient.invalidateQueries({ queryKey: ["order-messages", selectedOrderId] });
      queryClient.invalidateQueries({ queryKey: ["message-threads"] });
    });
    return () => es.close();
  }, [selectedOrderId, accessToken, queryClient, isLocalDev]);

  const sendMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/orders/${selectedOrderId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: text }),
      }),
    onSuccess: () => {
      setText("");
      queryClient.invalidateQueries({ queryKey: ["order-messages", selectedOrderId] });
      queryClient.invalidateQueries({ queryKey: ["message-threads"] });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => apiFetch(`/orders/${selectedOrderId}/confirm`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order", selectedOrderId] });
      queryClient.invalidateQueries({ queryKey: ["order-messages", selectedOrderId] });
      queryClient.invalidateQueries({ queryKey: ["message-threads"] });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !selectedOrderId) return;
    sendMutation.mutate();
  };

  if (isLoading) return <LoadingSpinner />;

  const selectedThread = threads.find((th) => th.order_id === selectedOrderId);
  const canConfirmSelected = Boolean(
    selectedThread?.is_buyer && ["paid", "assigned", "in_progress"].includes(selectedThread.status)
  );

  return (
    <AnimatedPage className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <MessageSquare className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">{t("Повідомлення", "Messages")}</h1>
          <p className="text-sm text-slate-400">
            {t(
              "Спілкування з продавцями й покупцями та системні сповіщення по угодах",
              "Direct chats and FunPay-style system notifications for every order"
            )}
          </p>
        </div>
      </div>

      {threads.length === 0 ? (
        <EmptyState
          title={t("Активних діалогів немає", "No active chats")}
          description={t(
            "Діалоги з'являться автоматично після покупки або продажу товару чи послуги.",
            "Chats appear automatically once you place or receive an order."
          )}
          action={
            <Link to="/catalog" className="btn-primary">
              {t("Перейти в каталог", "Open catalog")}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="card-gamer max-h-[640px] space-y-1.5 overflow-y-auto p-3 lg:col-span-4">
            {threads.map((th) => (
              <button
                key={th.order_id}
                type="button"
                onClick={() => setSelectedOrderId(th.order_id)}
                className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition ${
                  selectedOrderId === th.order_id
                    ? "border-amber-500/50 bg-amber-500/15"
                    : "border-transparent bg-black/55 hover:border-white/15"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-sky-400">
                    {th.counterparty_username || `#${th.order_number}`}
                  </span>
                  <OrderStatusBadge status={th.status} />
                </div>
                <div className="mt-1 truncate text-sm font-bold text-white">{th.service_title}</div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-mono text-slate-500">#{th.order_number}</span>
                  {typeof th.total_price_cents === "number" && (
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {formatUsd(th.total_price_cents)}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 truncate text-xs text-slate-400">
                  {th.last_message || t("Повідомлень ще немає", "No messages yet")}
                </div>
              </button>
            ))}
          </div>

          <div className="card-gamer flex h-[640px] flex-col p-5 lg:col-span-8">
            {selectedThread && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-bold text-white">
                      {selectedThread.service_title}
                    </span>
                    <OrderStatusBadge status={selectedThread.status} />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>#{selectedThread.order_number}</span>
                    {selectedThread.counterparty_username && (
                      <span>
                        ·{" "}
                        <strong className="text-sky-400">
                          {selectedThread.counterparty_username}
                        </strong>
                      </span>
                    )}
                    {typeof selectedThread.total_price_cents === "number" && (
                      <span className="font-mono font-semibold text-amber-400">
                        · {formatUsd(selectedThread.total_price_cents)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canConfirmSelected && (
                    <button
                      type="button"
                      disabled={confirmMutation.isPending}
                      onClick={() => confirmMutation.mutate()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {confirmMutation.isPending
                        ? t("Підтвердження...", "Confirming...")
                        : t("Підтвердити виконання", "Confirm completion")}
                    </button>
                  )}
                  <Link
                    to={`/orders/${selectedThread.order_id}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-black/55 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:border-amber-400/40"
                  >
                    {t("Деталі замовлення", "Order details")}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto pr-1">
              {selectedOrderId && (
                <OrderChatFeed
                  messages={messages}
                  currentUserId={user?.id}
                  orderId={selectedOrderId}
                  buyerUsername={selectedThread?.is_buyer ? user?.username : selectedThread?.counterparty_username}
                  sellerUsername={selectedThread?.is_buyer ? selectedThread?.counterparty_username : user?.username}
                />
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={onSubmit} className="mt-4 flex gap-2 border-t border-white/10 pt-3">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("Написати повідомлення...", "Write a message...")}
                className="input-field py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={sendMutation.isPending || !text.trim()}
                className="btn-primary min-h-[42px] px-4 py-2"
                aria-label={t("Надіслати", "Send")}
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </AnimatedPage>
  );
}
