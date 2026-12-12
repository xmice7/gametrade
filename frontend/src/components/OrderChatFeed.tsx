import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Code2, Copy, Info, ShieldCheck, Zap } from "lucide-react";
import { usePreferences } from "../lib/PreferencesContext";
import type { OrderMessage } from "../lib/types";

interface OrderChatFeedProps {
  messages: OrderMessage[];
  currentUserId?: string;
  orderId: string;
  buyerUsername?: string | null;
  sellerUsername?: string | null;
  emptyText?: string;
}

function formatCompactChatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(-2)} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function HighlightedNotificationText({
  text,
  orderId,
  buyerUsername,
  sellerUsername,
}: {
  text: string;
  orderId: string;
  buyerUsername?: string | null;
  sellerUsername?: string | null;
}) {
  const tokens: string[] = [String.raw`#GT-[A-Z0-9-]+`, "«Підтвердити виконання замовлення»"];
  if (buyerUsername && buyerUsername.trim().length >= 2) {
    tokens.push(escapeRegExp(buyerUsername.trim()));
  }
  if (sellerUsername && sellerUsername.trim().length >= 2 && sellerUsername !== buyerUsername) {
    tokens.push(escapeRegExp(sellerUsername.trim()));
  }
  const regex = new RegExp(`(${tokens.join("|")})`, "g");
  const lines = text.split("\n");

  return (
    <div className="space-y-1 text-[13px] leading-relaxed text-slate-200">
      {lines.map((line, lineIdx) => (
        <p key={lineIdx}>
          {line.split(regex).map((part, idx) => {
            if (!part) return null;
            if (part.startsWith("#GT-")) {
              return (
                <Link
                  key={idx}
                  to={`/orders/${orderId}`}
                  className="font-semibold text-sky-400 hover:underline"
                >
                  {part}
                </Link>
              );
            }
            if (
              (buyerUsername && part === buyerUsername.trim()) ||
              (sellerUsername && part === sellerUsername.trim())
            ) {
              return (
                <span key={idx} className="font-semibold text-sky-400">
                  {part}
                </span>
              );
            }
            if (part === "«Підтвердити виконання замовлення»") {
              return (
                <strong key={idx} className="font-semibold text-white">
                  {part}
                </strong>
              );
            }
            return <Fragment key={idx}>{part}</Fragment>;
          })}
        </p>
      ))}
    </div>
  );
}

export function OrderChatFeed({
  messages,
  currentUserId,
  orderId,
  buyerUsername,
  sellerUsername,
  emptyText,
}: OrderChatFeedProps) {
  const { t } = usePreferences();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyPayload = async (msgId: string, body: string) => {
    const clean = body.replace(/^\[Автоматична видача товару\]\s*/i, "").trim();
    await navigator.clipboard.writeText(clean);
    setCopiedId(msgId);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  if (messages.length === 0) {
    return (
      <p className="py-12 text-center text-xs text-slate-500">
        {emptyText || t("Повідомлень ще немає. Напишіть першим.", "No messages yet. Say hello first.")}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {messages.map((m) => {
        const isAutoDelivery = m.is_system && m.body.includes("Автоматична видача");
        const isProgressUpdate = m.body.startsWith("[Прогрес");
        const isSystemNotice = m.is_system && !isAutoDelivery && !isProgressUpdate;
        const isOwn = m.sender_id === currentUserId;
        const isAdmin = m.sender_role === "administrator";

        if (isSystemNotice) {
          return (
            <div key={m.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 px-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold tracking-tight text-white">GameTrade</span>
                  <span className="rounded bg-sky-500 px-2 py-0.5 text-[11px] font-bold leading-none text-white">
                    {t("сповіщення", "notification")}
                  </span>
                </div>
                <span className="text-[11px] tabular-nums text-slate-400">
                  {formatCompactChatDate(m.created_at)}
                </span>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-white/15 bg-zinc-900/90 px-4 py-3.5 shadow-sm">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500 text-zinc-950">
                  <Info className="h-3.5 w-3.5 stroke-[2.5]" />
                </div>
                <HighlightedNotificationText
                  text={m.body}
                  orderId={orderId}
                  buyerUsername={buyerUsername}
                  sellerUsername={sellerUsername}
                />
              </div>
            </div>
          );
        }

        if (isAutoDelivery) {
          const cleanPayload = m.body.replace(/^\[Автоматична видача товару\]\s*/i, "").trim();
          return (
            <div key={m.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 px-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold tracking-tight text-white">GameTrade</span>
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold leading-none text-zinc-950">
                    <Zap className="h-3 w-3" />
                    {t("автовидача", "auto-delivery")}
                  </span>
                </div>
                <span className="text-[11px] tabular-nums text-slate-400">
                  {formatCompactChatDate(m.created_at)}
                </span>
              </div>
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3">
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-amber-100">
                  {cleanPayload}
                </pre>
                <button
                  type="button"
                  onClick={() => copyPayload(m.id, m.body)}
                  className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-amber-300 transition hover:bg-black"
                >
                  {copiedId === m.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      {t("Скопійовано", "Copied")}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {t("Копіювати товар", "Copy payload")}
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        }

        return (
          <div key={m.id} className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl border px-3.5 py-2.5 text-xs ${
                isOwn
                  ? "border-amber-500/35 bg-amber-500/15 text-slate-100"
                  : "border-white/10 bg-zinc-900/90 text-slate-200"
              }`}
            >
              <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                  {isAdmin && <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />}
                  {isOwn ? t("Ви", "You") : m.sender_username}
                  {m.sender_badge === "Dev" && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300 ring-1 ring-indigo-400/35">
                      <Code2 className="h-2.5 w-2.5" />
                      Dev
                    </span>
                  )}
                  {isAdmin && m.sender_badge !== "Dev" && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                      {t("Підтримка", "Support")}
                    </span>
                  )}
                </span>
                <span className="tabular-nums">{formatCompactChatDate(m.created_at)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-100">
                {m.body}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
