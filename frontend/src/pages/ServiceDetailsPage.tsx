import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Clock, Lock, Package, Shield, Sliders, Star, User as UserIcon, Zap } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatDateTime, PRICING_MODEL_LABELS } from "../lib/format";
import { getGameVisual } from "../lib/gameVisuals";
import { usePreferences } from "../lib/PreferencesContext";
import type { Review, ServiceDetail } from "../lib/types";
import { GameCoverImage } from "../components/ShowcaseComponents";
import { AnimatedPage, EmptyState, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

export function ServiceDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const { formatPrice, t } = usePreferences();

  const { data: service, isLoading, error } = useQuery({
    queryKey: ["service", slug],
    queryFn: () => apiFetch<ServiceDetail>(`/catalog/services/${slug}`),
    enabled: Boolean(slug),
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["service-reviews", service?.id],
    queryFn: () => apiFetch<Review[]>(`/catalog/services/${service!.id}/reviews`),
    enabled: Boolean(service?.id),
  });

  if (isLoading) return <LoadingSpinner />;
  if (error || !service) {
    return (
      <ErrorBanner
        message={error instanceof Error ? error.message : t("Пропозицію не знайдено", "Offer not found")}
      />
    );
  }

  const vis = getGameVisual(service.game_slug, service.game_name);
  const isP2P = Boolean(service.seller_id);

  return (
    <AnimatedPage className="space-y-8">
      <Link
        to={`/catalog?game=${service.game_slug}`}
        className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition hover:text-amber-300"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("Усі пропозиції", "All offers")}: {service.game_name}
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.75fr_1fr]">
        <div className="space-y-6">
          <div className="card-gamer overflow-hidden">

            <div className="relative min-h-[220px] overflow-hidden border-b border-white/[0.08] p-6 sm:p-8">
              <div className="pointer-events-none absolute inset-0 opacity-45">
                {service.image_url ? (
                  <img
                    src={service.image_url}
                    alt={service.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <GameCoverImage
                    slug={service.game_slug}
                    name={service.game_name}
                    className="h-full w-full"
                  />
                )}
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/75 to-black/30" />

              <div className="relative z-10 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-lg border bg-black/80 px-2.5 py-1 font-mono font-bold ${vis.badgeClass}`}>
                    {service.game_name}
                  </span>
                  {service.category_name && (
                    <span className="rounded-lg border border-white/15 bg-black/80 px-2.5 py-1 text-slate-200">
                      {service.category_name}
                    </span>
                  )}
                  {service.auto_delivery ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-black/80 px-2.5 py-1 font-bold text-amber-300">
                      <Zap className="h-3.5 w-3.5" />
                      {t("Миттєва автовидача", "Instant Auto-Delivery")}
                    </span>
                  ) : (
                    <span className="rounded-lg border border-white/15 bg-black/80 px-2.5 py-1 text-slate-300">
                      {PRICING_MODEL_LABELS[service.pricing_model] || service.pricing_model}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                  {service.title}
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-slate-200">
                  {service.short_description}
                </p>
              </div>
            </div>

            <div className="space-y-6 p-6 sm:p-8">
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
                {service.description}
              </div>

              {service.options.length > 0 && (
                <div className="space-y-3 border-t border-white/10 pt-5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {t("Параметри замовлення", "Order parameters")} ({service.options.length})
                  </h2>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {service.options.map((opt) => (
                      <div
                        key={opt.id}
                        className="rounded-xl border border-white/[0.07] bg-canvas/80 px-4 py-3 text-sm"
                      >
                        <div className="font-semibold text-slate-100">{opt.label}</div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          {opt.is_required ? t("Базовий параметр", "Base option") : t("Додаткова опція", "Add-on")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <section className="space-y-4">
            <h2 className="text-lg font-bold text-white">
              {t("Відгуки покупців", "Buyer reviews")} ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <EmptyState
                title={t("Поки немає відгуків", "No reviews yet")}
                description={t(
                  "Відгуки публікуються лише покупцями після фактичного виконання угоди.",
                  "Reviews are only posted by verified buyers after completion."
                )}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {reviews.map((rev) => (
                  <div key={rev.id} className="card-gamer space-y-2 p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{rev.customer_username}</span>
                      <span className="flex items-center gap-0.5 font-mono text-xs text-amber-400">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        ))}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300">{rev.comment}</p>
                    <div className="text-[11px] text-slate-500">{formatDateTime(rev.created_at)}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="card-gamer h-fit space-y-5 overflow-hidden p-6 lg:sticky lg:top-24">
          {service.image_url ? (
            <img
              src={service.image_url}
              alt={service.title}
              className="h-36 w-full rounded-xl border border-white/10 object-cover"
            />
          ) : (
            <GameCoverImage
              slug={service.game_slug}
              name={service.game_name}
              className="h-32 w-full rounded-xl border border-white/10"
            />
          )}

          {service.seller_username && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/70 p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {service.seller_avatar_url ? (
                  <img
                    src={service.seller_avatar_url}
                    alt={service.seller_username}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-amber-400/50"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-xs font-bold uppercase text-amber-300">
                    <UserIcon className="h-4 w-4" />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{service.seller_username}</div>
                  <div className="text-[11px] text-emerald-400">{t("Верифікований продавець", "Verified seller")}</div>
                </div>
              </div>
              {service.stock_quantity !== null && service.stock_quantity !== undefined && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface px-2.5 py-1 font-mono text-xs text-slate-200">
                  <Package className="h-3.5 w-3.5 text-cyan-400" />
                  {service.stock_quantity} шт.
                </span>
              )}
            </div>
          )}

          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
              {isP2P ? t("Ціна за одиницю", "Unit price") : t("Стартова вартість від", "Starting from")}
            </div>
            <div className="mt-1 font-mono text-3xl font-extrabold text-amber-400 tabular-nums">
              {formatPrice(service.min_price_cents)}
            </div>
          </div>

          <div className="space-y-3 border-y border-white/10 py-4 text-sm text-slate-300">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-400">
                <Clock className="h-4 w-4 text-cyan-400" /> {t("Середній час", "Delivery ETA")}
              </span>
              <span className="font-mono font-semibold text-white">
                {service.auto_delivery ? t("Миттєво", "Instant") : `~${service.base_eta_hours} ${t("год", "h")}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-400">
                <Star className="h-4 w-4 text-amber-400" /> {t("Рейтинг", "Rating")}
              </span>
              <span className="font-semibold text-white">
                {service.reviews_count > 0
                  ? `${service.avg_rating.toFixed(1)} (${service.reviews_count})`
                  : t("Ще немає відгуків", "No reviews yet")}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-400">
                <Lock className="h-4 w-4 text-emerald-400" /> {t("Передача даних", "Credentials")}
              </span>
              <span className="font-medium text-slate-200">
                {service.requires_credentials ? t("Потрібні (AES)", "Required (AES)") : t("Не потрібні", "Not required")}
              </span>
            </div>
          </div>

          <Link to={`/services/${service.slug}/configure`} className="btn-primary w-full py-3.5 text-base">
            <Sliders className="h-4 w-4" />
            {isP2P ? t("Купити зараз", "Buy now") : t("Налаштувати та замовити", "Configure & Order")}
          </Link>

          <div className="space-y-2 pt-1 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              {t("Захист оплати через Escrow-сервіс до підтвердження", "Escrow payment protection until delivery")}
            </div>
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 shrink-0 text-amber-400" />
              {t("Гарантована фіксація ціни до моменту оплати", "Price locked prior to checkout")}
            </div>
          </div>
        </aside>
      </div>
    </AnimatedPage>
  );
}
