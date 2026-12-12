import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import { ApiError, apiFetch } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { formatUsd } from "../lib/format";
import { getGameVisual } from "../lib/gameVisuals";
import { usePreferences } from "../lib/PreferencesContext";
import type { OrderDetail, PriceBreakdown, ServiceDetail, ServiceOption } from "../lib/types";
import { GameCoverImage } from "../components/ShowcaseComponents";
import { AnimatedPage, ErrorBanner, LoadingSpinner } from "../components/UiPrimitives";

function buildInitialConfig(service: ServiceDetail): Record<string, unknown> {
  const initial: Record<string, unknown> = {};
  for (const opt of service.options) {
    if (opt.option_type === "choice" && opt.choices_json && opt.choices_json.length > 0) {
      initial[opt.code] = opt.choices_json[0].code;
    } else if (opt.option_type === "number_range") {
      initial[opt.code] = opt.is_required ? opt.min_value ?? 1 : 0;
    } else if (opt.option_type === "range_pair") {
      const min = opt.min_value ?? 0;
      const step = opt.step_value ?? 1;
      const max = opt.max_value ?? min + step;
      initial[opt.code] = { from: min, to: Math.min(max, min + step) };
    } else if (opt.option_type === "checkbox") {
      initial[opt.code] = false;
    } else if (opt.option_type === "multi_select") {
      initial[opt.code] =
        opt.is_required && opt.choices_json && opt.choices_json.length > 0
          ? [opt.choices_json[0].code]
          : [];
    }
  }
  return initial;
}

export function ServiceConfiguratorPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = usePreferences();

  const { data: service, isLoading, error } = useQuery({
    queryKey: ["service", slug],
    queryFn: () => apiFetch<ServiceDetail>(`/catalog/services/${slug}`),
    enabled: Boolean(slug),
  });

  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [comment, setComment] = useState("");
  const [gameLogin, setGameLogin] = useState("player@gametrade-demo.com");
  const [gamePassword, setGamePassword] = useState("SafeBoostPass123!");
  const [serverRegion, setServerRegion] = useState("EU");
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    if (service) {
      setConfig(buildInitialConfig(service));
    }
  }, [service]);

  const disabledCodes = useMemo(() => {
    const disabled = new Set<string>();
    if (!service) return disabled;
    const byId = new Map(service.options.map((o) => [o.id, o]));
    for (const rule of service.option_rules) {
      if (rule.relation_type !== "disables_when_value") continue;
      const src = byId.get(rule.source_option_id);
      const tgt = byId.get(rule.target_option_id);
      if (!src || !tgt) continue;
      const val = config[src.code];
      const condVals = rule.condition_json?.values || [];
      if (typeof val === "string" && condVals.includes(val)) {
        disabled.add(tgt.code);
      }
    }
    return disabled;
  }, [service, config]);

  const activePayloadConfig = useMemo(() => {
    if (!service) return {};
    const out: Record<string, unknown> = {};
    for (const opt of service.options) {
      if (disabledCodes.has(opt.code)) continue;
      if (opt.code in config) {
        out[opt.code] = config[opt.code];
      }
    }
    return out;
  }, [service, config, disabledCodes]);

  const {
    data: breakdown,
    error: pricingError,
    isFetching: isCalculating,
  } = useQuery({
    queryKey: ["pricing", service?.id, activePayloadConfig, appliedPromo],
    queryFn: () =>
      apiFetch<PriceBreakdown>("/pricing/calculate", {
        method: "POST",
        body: JSON.stringify({
          service_id: service!.id,
          configuration: activePayloadConfig,
          promo_code: appliedPromo || null,
        }),
      }),
    enabled: Boolean(service && Object.keys(activePayloadConfig).length > 0),
    retry: false,
  });

  const createOrderMutation = useMutation({
    mutationFn: () =>
      apiFetch<OrderDetail>("/orders", {
        method: "POST",
        body: JSON.stringify({
          service_id: service!.id,
          configuration: activePayloadConfig,
          promo_code: appliedPromo || null,
          customer_comment: comment.trim() || null,
          credentials: service!.requires_credentials
            ? {
                game_login: gameLogin.trim(),
                game_password: gamePassword,
                server_region: serverRegion,
              }
            : null,
        }),
      }),
    onSuccess: (created) => {
      navigate(`/checkout/${created.id}`);
    },
    onError: (err) => {
      setOrderError(err instanceof Error ? err.message : "Не вдалося створити замовлення");
    },
  });

  const setOptionValue = (opt: ServiceOption, value: unknown) => {
    setOrderError(null);
    setConfig((prev) => {
      const next = { ...prev, [opt.code]: value };
      if (service && opt.option_type === "checkbox" && value === true) {
        const byId = new Map(service.options.map((o) => [o.id, o]));
        for (const r of service.option_rules) {
          if (r.relation_type === "excludes" && r.source_option_id === opt.id) {
            const target = byId.get(r.target_option_id);
            if (target) next[target.code] = false;
          }
          if (r.relation_type === "excludes" && r.target_option_id === opt.id) {
            const src = byId.get(r.source_option_id);
            if (src) next[src.code] = false;
          }
        }
      }
      return next;
    });
  };

  if (isLoading) return <LoadingSpinner />;
  if (error || !service) {
    return (
      <ErrorBanner
        message={error instanceof Error ? error.message : "Не вдалося завантажити конфігуратор"}
      />
    );
  }

  const vis = getGameVisual(service.game_slug, service.game_name);
  const pricingErrorMessage =
    pricingError instanceof ApiError
      ? pricingError.message
      : pricingError instanceof Error
      ? pricingError.message
      : null;

  return (
    <AnimatedPage className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/services/${service.slug}`}
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition hover:text-amber-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад до опису послуги
        </Link>
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-surface px-3 py-1 text-xs text-slate-300">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          {service.game_name} · Калькулятор замовлення
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">

        <div className="space-y-5">
          <div className="card-panel overflow-hidden">

            <div className="relative overflow-hidden border-b border-white/[0.08] p-6 sm:p-7">
              <div className="pointer-events-none absolute inset-0 opacity-40">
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
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black via-black/80 to-black/40" />

              <div className="relative z-10 flex items-center gap-4">
                {service.image_url ? (
                  <img
                    src={service.image_url}
                    alt={service.title}
                    className="hidden h-16 w-28 shrink-0 rounded-xl border border-white/15 object-cover sm:block"
                  />
                ) : (
                  <GameCoverImage
                    slug={service.game_slug}
                    name={service.game_name}
                    className="hidden h-16 w-28 shrink-0 rounded-xl border border-white/15 sm:block"
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-block rounded-md border bg-black/80 px-2 py-0.5 font-mono text-[10px] font-bold ${vis.badgeClass}`}
                    >
                      {service.game_name}
                    </span>
                    {service.seller_username && (
                      <span className="rounded-md border border-white/15 bg-black/80 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                        @{service.seller_username}
                      </span>
                    )}
                    {service.auto_delivery && (
                      <span className="rounded-md border border-amber-400/40 bg-black/80 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        {t("Автовидача", "Instant")}
                      </span>
                    )}
                  </div>
                  <h1 className="mt-1.5 text-xl font-extrabold text-white sm:text-2xl">
                    {service.title}
                  </h1>
                  <p className="mt-1 text-sm text-slate-300">{service.short_description}</p>
                </div>
              </div>
            </div>

            <div className="space-y-7 p-6">
              {service.options.map((opt) => {
                if (disabledCodes.has(opt.code)) return null;

                if (opt.option_type === "choice") {
                  const selected = String(config[opt.code] ?? "");
                  return (
                    <div key={opt.id} className="space-y-3">
                      <label className="block text-sm font-semibold text-white">{opt.label}</label>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {(opt.choices_json || []).map((ch) => {
                          const isSelected = selected === ch.code;
                          return (
                            <button
                              key={ch.code}
                              type="button"
                              onClick={() => setOptionValue(opt, ch.code)}
                              className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${
                                isSelected
                                  ? "border-amber-500/70 bg-amber-500/15 font-semibold text-amber-100 shadow-sm"
                                  : "border-white/10 bg-canvas/80 text-slate-300 hover:border-white/25 hover:text-white"
                              }`}
                            >
                              <span>{ch.label || ch.code}</span>
                              {isSelected && <Check className="h-4 w-4 shrink-0 text-amber-400" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                if (opt.option_type === "multi_select") {
                  const selectedList = Array.isArray(config[opt.code])
                    ? (config[opt.code] as string[])
                    : [];
                  return (
                    <div key={opt.id} className="space-y-3">
                      <label className="block text-sm font-semibold text-white">{opt.label}</label>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {(opt.choices_json || []).map((ch) => {
                          const checked = selectedList.includes(ch.code);
                          return (
                            <label
                              key={ch.code}
                              className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-sm transition ${
                                checked
                                  ? "border-amber-500/70 bg-amber-500/15 text-amber-100"
                                  : "border-white/10 bg-canvas/80 text-slate-300 hover:border-white/25"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? selectedList.filter((x) => x !== ch.code)
                                      : [...selectedList, ch.code];
                                    setOptionValue(opt, next);
                                  }}
                                  className="h-4 w-4 accent-amber-500"
                                />
                                <span>{ch.label || ch.code}</span>
                              </span>
                              {ch.price_cents !== undefined && (
                                <span className="font-mono text-xs font-semibold text-amber-400">
                                  {formatUsd(ch.price_cents)}
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                if (opt.option_type === "number_range") {
                  const min = opt.min_value ?? 0;
                  const max = opt.max_value ?? 100;
                  const step = opt.step_value ?? 1;
                  const val = Number(config[opt.code] ?? min);
                  return (
                    <div
                      key={opt.id}
                      className="space-y-3 rounded-xl border border-white/[0.07] bg-canvas/50 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-semibold text-white">{opt.label}</label>
                        <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                          {val}
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={val}
                          onChange={(e) => setOptionValue(opt, Number(e.target.value))}
                          className="h-2 flex-1 cursor-pointer accent-amber-500"
                        />
                        <input
                          type="number"
                          min={min}
                          max={max}
                          step={step}
                          value={val}
                          onChange={(e) => setOptionValue(opt, Number(e.target.value))}
                          className="input-field w-28 text-center font-mono tabular-nums"
                        />
                      </div>
                      <div className="flex justify-between font-mono text-[11px] text-slate-500">
                        <span>Мін: {min}</span>
                        <span>Крок: {step}</span>
                        <span>Макс: {max}</span>
                      </div>
                    </div>
                  );
                }

                if (opt.option_type === "range_pair") {
                  const min = opt.min_value ?? 0;
                  const max = opt.max_value ?? 100;
                  const step = opt.step_value ?? 1;
                  const pair = (config[opt.code] as { from: number; to: number }) || {
                    from: min,
                    to: Math.min(max, min + step),
                  };
                  return (
                    <div
                      key={opt.id}
                      className="space-y-3 rounded-xl border border-white/[0.07] bg-canvas/50 p-4"
                    >
                      <label className="block text-sm font-semibold text-white">{opt.label}</label>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <span className="mb-1 block text-xs text-slate-400">Поточне значення</span>
                          <input
                            type="number"
                            min={min}
                            max={max - step}
                            step={step}
                            value={pair.from}
                            onChange={(e) =>
                              setOptionValue(opt, { ...pair, from: Number(e.target.value) })
                            }
                            className="input-field font-mono tabular-nums"
                          />
                        </div>
                        <div>
                          <span className="mb-1 block text-xs text-slate-400">Бажане значення</span>
                          <input
                            type="number"
                            min={min + step}
                            max={max}
                            step={step}
                            value={pair.to}
                            onChange={(e) =>
                              setOptionValue(opt, { ...pair, to: Number(e.target.value) })
                            }
                            className="input-field font-mono tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Межі: {min}–{max}, крок {step}
                      </div>
                    </div>
                  );
                }

                if (opt.option_type === "checkbox") {
                  const checked = Boolean(config[opt.code]);
                  return (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3.5 text-sm transition ${
                        checked
                          ? "border-amber-500/70 bg-amber-500/15 text-amber-100"
                          : "border-white/10 bg-canvas/80 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setOptionValue(opt, e.target.checked)}
                          className="h-4 w-4 accent-amber-500"
                        />
                        <span className="font-medium">{opt.label}</span>
                      </span>
                      {opt.min_quantity && (
                        <span className="font-mono text-xs text-slate-400">
                          від {opt.min_quantity} од.
                        </span>
                      )}
                      {opt.min_base_amount_cents && (
                        <span className="font-mono text-xs text-slate-400">
                          від {formatUsd(opt.min_base_amount_cents)}
                        </span>
                      )}
                    </label>
                  );
                }
                return null;
              })}
            </div>
          </div>

          <div className="card-panel space-y-5 p-6">
            <h2 className="text-base font-bold text-white">Параметри виконання та побажання</h2>

            {service.requires_credentials && (
              <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <Lock className="h-4 w-4" />
                  Захищений сейф доступу (шифрування AES + автоочищення після завершення)
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Регіон / Сервер</label>
                    <select
                      value={serverRegion}
                      onChange={(e) => setServerRegion(e.target.value)}
                      className="input-field"
                    >
                      <option value="EU">EU (Європа)</option>
                      <option value="NA">NA (Америка)</option>
                      <option value="ASIA">ASIA (Азія)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Логін ігрового акаунта</label>
                    <input
                      type="text"
                      value={gameLogin}
                      onChange={(e) => setGameLogin(e.target.value)}
                      className="input-field"
                      placeholder="fake_player@test"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Пароль</label>
                    <input
                      type="password"
                      value={gamePassword}
                      onChange={(e) => setGamePassword(e.target.value)}
                      className="input-field"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Побажання для виконавця
              </label>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Наприклад: зручний графік гри, бажані герої або стрім..."
                className="input-field"
              />
            </div>
          </div>
        </div>

        <aside className="card-panel h-fit space-y-5 p-6 lg:sticky lg:top-24">
          <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
            <h2 className="text-base font-bold text-white">Підсумок замовлення</h2>
            {isCalculating && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-amber-400" />
                Оновлення...
              </span>
            )}
          </div>

          {pricingErrorMessage ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{pricingErrorMessage}</span>
            </div>
          ) : breakdown ? (
            <div className="space-y-3 text-sm">
              <div className="space-y-2.5">
                {breakdown.items.map((item, idx) => (
                  <div key={`${item.code}-${idx}`} className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">{item.label}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        item.amount_cents < 0 ? "text-emerald-400" : "text-slate-100"
                      }`}
                    >
                      {item.amount_cents < 0
                        ? `-${formatUsd(Math.abs(item.amount_cents))}`
                        : formatUsd(item.amount_cents)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/10 pt-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-cyan-400" />
                    Орієнтовний термін
                  </span>
                  <span className="font-mono text-slate-200">~{breakdown.estimated_hours} год</span>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-base font-bold text-white">Разом до сплати</span>
                  <span className="font-mono text-3xl font-extrabold text-amber-400 tabular-nums">
                    {formatUsd(breakdown.total_price_cents)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-400">Оберіть параметри для розрахунку вартості.</p>
          )}

          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Tag className="h-3.5 w-3.5 text-amber-400" /> Промокод (наприклад: WELCOME10 або FLAT5)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="Введіть код"
                className="input-field py-2 text-xs uppercase"
              />
              <button
                type="button"
                onClick={() => setAppliedPromo(promoCode.trim().toUpperCase())}
                className="btn-secondary min-h-[38px] py-2 text-xs"
              >
                Застосувати
              </button>
            </div>
          </div>

          {orderError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {orderError}
            </div>
          )}

          {!user ? (
            <Link to="/login" className="btn-primary w-full py-3">
              {t("Увійдіть для оформлення покупки", "Log in to purchase")}
            </Link>
          ) : service.seller_id && service.seller_id === user.id ? (
            <Link to={`/lots/${service.id}/edit`} className="btn-secondary w-full py-3">
              {t("Це ваша пропозиція · Редагувати", "Your offer · Edit listing")}
            </Link>
          ) : (
            <button
              type="button"
              disabled={!breakdown || Boolean(pricingErrorMessage) || createOrderMutation.isPending}
              onClick={() => createOrderMutation.mutate()}
              className="btn-primary w-full py-3"
            >
              {createOrderMutation.isPending
                ? t("Оформлення...", "Creating order...")
                : service.seller_id
                ? t("Оформити покупку", "Proceed to payment")
                : t("Оформити замовлення", "Place order")}
            </button>
          )}

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>100% захист угоди: виплата виконавцю лише після виконання.</span>
          </div>
        </aside>
      </div>
    </AnimatedPage>
  );
}
