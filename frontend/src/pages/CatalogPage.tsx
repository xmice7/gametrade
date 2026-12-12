import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Clock,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  User as UserIcon,
  Zap,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatUsd, PRICING_MODEL_LABELS } from "../lib/format";
import { getGameVisual } from "../lib/gameVisuals";
import { usePreferences } from "../lib/PreferencesContext";
import type { Category, Game, PaginatedServices } from "../lib/types";
import { GameCoverImage, TiltServiceCard } from "../components/ShowcaseComponents";
import { AnimatedPage, EmptyState, ErrorBanner, SkeletonCards } from "../components/UiPrimitives";

function getSellButtonLabel(category: Category | undefined, game: Game | undefined, isEn: boolean): string {
  if (category) {
    const slug = category.slug.toLowerCase();
    if (slug.includes("account")) return isEn ? "Sell Account" : "Продати акаунт";
    if (slug.includes("valorant-points")) return isEn ? "Sell Valorant Points" : "Продати Valorant Points";
    if (slug.includes("riot-points")) return isEn ? "Sell Riot Points" : "Продати Riot Points";
    if (slug.includes("skin")) return isEn ? "Sell Skins" : "Продати скіни";
    if (slug.includes("gold")) return isEn ? "Sell Gold" : "Продати золото";
    if (slug.includes("vbucks")) return isEn ? "Sell V-Bucks" : "Продати V-Bucks";
    if (slug.includes("robux")) return isEn ? "Sell Robux" : "Продати Robux";
    if (slug.includes("gem")) return isEn ? "Sell Gems" : "Продати гемси";
    if (slug.includes("crystal")) return isEn ? "Sell Crystals" : "Продати кристали";
    if (slug.includes("currency")) return isEn ? "Sell Currency" : "Продати валюту";
    if (slug.includes("item")) return isEn ? "Sell Items" : "Продати предмети";
    if (slug.includes("boost") || slug.includes("mission") || slug.includes("rank")) {
      return isEn ? "Offer Boost Service" : "Запропонувати буст";
    }
    return isEn ? `Sell: ${category.name}` : `Продати: ${category.name}`;
  }
  if (game) return isEn ? `Sell in ${game.name}` : `Продати в ${game.name}`;
  return isEn ? "Sell item" : "Продати товар";
}

export function CatalogPage() {
  const { lang, t } = usePreferences();
  const isEn = lang === "en";
  const [searchParams, setSearchParams] = useSearchParams();
  const gameSlug = searchParams.get("game") || "";
  const categorySlug = searchParams.get("category") || "";
  const pricingModel = searchParams.get("model") || "";
  const sort = searchParams.get("sort") || "popular";
  const search = searchParams.get("q") || "";
  const page = Number(searchParams.get("page") || "1");
  const [gameFilterText, setGameFilterText] = useState("");

  const { data: games = [] } = useQuery({
    queryKey: ["games"],
    queryFn: () => apiFetch<Game[]>("/catalog/games"),
    staleTime: 5 * 60_000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories", gameSlug],
    queryFn: () =>
      apiFetch<Category[]>(
        gameSlug ? `/catalog/categories?game_slug=${encodeURIComponent(gameSlug)}` : "/catalog/categories"
      ),
    enabled: Boolean(gameSlug),
    staleTime: 5 * 60_000,
  });

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (gameSlug) p.set("game_slug", gameSlug);
    if (categorySlug) p.set("category_slug", categorySlug);
    if (pricingModel) p.set("pricing_model", pricingModel);
    if (search) p.set("search", search);
    p.set("sort", sort);
    p.set("page", String(page));
    p.set("page_size", "12");
    return p.toString();
  }, [gameSlug, categorySlug, pricingModel, search, sort, page]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["services", queryString],
    queryFn: () => apiFetch<PaginatedServices>(`/catalog/services?${queryString}`),
    placeholderData: keepPreviousData,
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.set("page", "1");
    if (key === "game") next.delete("category");
    setSearchParams(next);
  };

  const resetAllFilters = () => {
    setSearchParams(new URLSearchParams());
    setGameFilterText("");
  };

  const visibleGames = useMemo(() => {
    const q = gameFilterText.trim().toLowerCase();
    if (!q) return games;
    return games.filter((g) => g.name.toLowerCase().includes(q));
  }, [games, gameFilterText]);

  const activeGame = useMemo(() => games.find((g) => g.slug === gameSlug), [games, gameSlug]);
  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === categorySlug),
    [categories, categorySlug]
  );
  const activeVisual = getGameVisual(activeGame?.slug, activeGame?.name);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  const sellUrl = (() => {
    const p = new URLSearchParams();
    if (gameSlug) p.set("game", gameSlug);
    if (categorySlug) p.set("category", categorySlug);
    const qs = p.toString();
    return qs ? `/sell?${qs}` : "/sell";
  })();
  const sellButtonLabel = getSellButtonLabel(activeCategory, activeGame, isEn);

  return (
    <AnimatedPage className="space-y-6">

      <div className="card-gamer relative overflow-hidden rounded-3xl">
        {activeGame ? (
          <div className="pointer-events-none absolute inset-0 opacity-35">
            <GameCoverImage slug={activeGame.slug} name={activeGame.name} className="h-full w-full" />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="bg-tactical-grid pointer-events-none absolute inset-0 opacity-60"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/45"
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-5 p-6 sm:p-8">
          <div className="flex items-center gap-4">
            {activeGame && (
              <GameCoverImage
                slug={activeGame.slug}
                name={activeGame.name}
                className="hidden h-20 w-36 shrink-0 rounded-2xl border border-white/15 shadow-lg sm:block"
              />
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-lg border bg-black/75 px-2.5 py-0.5 font-mono text-[11px] font-bold ${activeVisual.badgeClass}`}
                >
                  {activeGame ? activeVisual.genre : t("28 ОНЛАЙН-ІГОР", "28 ONLINE GAMES")}
                </span>
                {activeGame && (
                  <span className="text-xs font-medium text-amber-300">
                    {activeVisual.demandBadge}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {activeGame
                  ? activeCategory
                    ? `${activeGame.name}: ${activeCategory.name}`
                    : activeGame.name
                  : t("Каталог ігрових пропозицій", "Gaming Marketplace Catalog")}
              </h1>
              <p className="max-w-2xl text-sm text-slate-300">
                {activeGame
                  ? activeVisual.tagline
                  : t(
                      "Акаунти, ігрова валюта, Valorant Points, скіни та послуги безпосередньо між гравцями.",
                      "Accounts, currency, points, skins, and boosting directly between players."
                    )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link to={sellUrl} className="btn-primary px-5 py-2.5 text-sm">
              <Plus className="h-4 w-4" />
              {sellButtonLabel}
            </Link>
            <div className="rounded-2xl border border-white/15 bg-black/80 px-4 py-2.5 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                {t("Пропозицій", "Offers")}
              </div>
              <div className="font-mono text-xl font-extrabold text-amber-400 tabular-nums">
                {data?.total ?? 0}
              </div>
            </div>
          </div>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-black/70 p-2.5">
          <button
            type="button"
            onClick={() => updateParam("category", "")}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              !categorySlug
                ? "bg-amber-500 text-slate-950 shadow"
                : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            {t("Усі розділи", "All sections")}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => updateParam("category", c.slug)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                categorySlug === c.slug
                  ? "bg-amber-500 text-slate-950 shadow"
                  : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[290px_1fr]">

        <aside className="card-panel h-fit space-y-5 p-4 lg:sticky lg:top-20">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
                {t("Ігри", "Games")} ({games.length})
              </span>
              {(gameSlug || categorySlug || pricingModel || search) && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-amber-400 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  {t("Скинути", "Reset")}
                </button>
              )}
            </div>

            <input
              type="text"
              value={gameFilterText}
              onChange={(e) => setGameFilterText(e.target.value)}
              placeholder={t("Швидкий фільтр гри...", "Filter game...")}
              aria-label="Фільтр ігор"
              className="input-field py-2 text-xs"
            />

            <div className="max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => updateParam("game", "")}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                  !gameSlug
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-slate-300 hover:bg-white/[0.06]"
                }`}
              >
                <span>{t("Усі ігри маркетплейсу", "All marketplace games")}</span>
                <span className="font-mono text-[10px] opacity-80">{games.length}</span>
              </button>

              {visibleGames.map((g) => {
                const selected = gameSlug === g.slug;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => updateParam("game", g.slug)}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl p-1.5 pr-2.5 text-left text-xs font-medium transition ${
                      selected
                        ? "bg-amber-500 font-bold text-slate-950 shadow"
                        : "text-slate-300 hover:bg-white/[0.06]"
                    }`}
                  >
                    <GameCoverImage
                      slug={g.slug}
                      name={g.name}
                      className="h-8 w-12 shrink-0 rounded-lg border border-black/20"
                    />
                    <span className="truncate">{g.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {categories.length > 0 && (
            <div className="space-y-2.5 border-t border-white/10 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Tag className="h-3.5 w-3.5 text-cyan-400" />
                {t("Розділи гри", "Categories")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => updateParam("category", "")}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    !categorySlug
                      ? "bg-cyan-500/20 text-cyan-300"
                      : "bg-canvas text-slate-400 hover:text-white"
                  }`}
                >
                  {t("Усі", "All")}
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => updateParam("category", c.slug)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      categorySlug === c.slug
                        ? "bg-cyan-500/20 text-cyan-300"
                        : "bg-canvas text-slate-400 hover:text-white"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <div className="space-y-5">
          <div className="card-panel flex flex-wrap items-center gap-3 p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => updateParam("q", e.target.value)}
                placeholder={t(
                  "Пошук пропозиції за назвою або описом...",
                  "Search offer by title or description..."
                )}
                aria-label="Пошук послуги"
                className="input-field pl-10"
              />
            </div>

            <select
              value={pricingModel}
              onChange={(e) => updateParam("model", e.target.value)}
              aria-label="Формат"
              className="input-field w-full sm:w-48"
            >
              <option value="">{t("Усі типи пропозицій", "All formats")}</option>
              <option value="per_unit">{t("Поштучно / Валюта", "Per unit / Currency")}</option>
              <option value="range">{t("Діапазон рейтингу", "Rank range")}</option>
              <option value="item_selection">{t("Вибір позицій", "Item selection")}</option>
              <option value="fixed_package">{t("Готовий пакет", "Fixed package")}</option>
              <option value="time_based">{t("Погодинно / бої", "Hourly / battles")}</option>
              <option value="hybrid">{t("Комбінований", "Hybrid")}</option>
            </select>

            <select
              value={sort}
              onChange={(e) => updateParam("sort", e.target.value)}
              aria-label="Сортування"
              className="input-field w-full sm:w-44"
            >
              <option value="popular">{t("За популярністю", "Most popular")}</option>
              <option value="rating">{t("За рейтингом", "Top rated")}</option>
              <option value="price_asc">{t("Спочатку дешевші", "Price: low to high")}</option>
              <option value="newest">{t("Найновіші", "Newest")}</option>
            </select>
          </div>

          {isLoading ? (
            <SkeletonCards count={6} />
          ) : error ? (
            <ErrorBanner
              message={error instanceof Error ? error.message : "Не вдалося завантажити каталог"}
              onRetry={() => refetch()}
            />
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              title={t("Пропозицій у цьому розділі поки немає", "No offers found in this section")}
              description={t(
                "Станьте першим продавцем у цьому розділі або скиньте фільтри!",
                "Be the first seller in this section or reset filters!"
              )}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to={sellUrl} className="btn-primary">
                    <Plus className="h-4 w-4" />
                    {sellButtonLabel}
                  </Link>
                  <button type="button" onClick={resetAllFilters} className="btn-secondary">
                    {t("Скинути фільтри", "Reset filters")}
                  </button>
                </div>
              }
            />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((svc) => {
                  const vis = getGameVisual(svc.game_slug, svc.game_name);
                  return (
                    <TiltServiceCard key={svc.id}>
                      <div>
                        <div className="relative h-40 w-full overflow-hidden">
                          {svc.image_url ? (
                            <img
                              src={svc.image_url}
                              alt={svc.title}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover transition duration-300 group-hover:brightness-110"
                            />
                          ) : (
                            <GameCoverImage
                              slug={svc.game_slug}
                              name={svc.game_name}
                              className="h-full w-full"
                              imgClassName="transition duration-300 group-hover:brightness-110"
                            />
                          )}
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-transparent" />

                          <div className="absolute left-3.5 right-3.5 top-3 flex items-center justify-between gap-2">
                            <span
                              className={`rounded-lg border bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold ${vis.badgeClass}`}
                            >
                              {svc.category_name || svc.game_name}
                            </span>
                            {svc.auto_delivery ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-black/80 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                <Zap className="h-3 w-3" />
                                {t("Автовидача", "Instant")}
                              </span>
                            ) : (
                              <span className="rounded-lg border border-white/15 bg-black/75 px-2 py-0.5 text-[10px] font-medium text-slate-200">
                                {PRICING_MODEL_LABELS[svc.pricing_model] || svc.pricing_model}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-5 pt-3">
                          <Link
                            to={`/services/${svc.slug}`}
                            className="line-clamp-2 text-base font-bold text-white transition hover:text-amber-300"
                          >
                            {svc.title}
                          </Link>

                          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                            {svc.seller_username ? (
                              <span className="inline-flex items-center gap-1.5 font-medium text-cyan-300">
                                {svc.seller_avatar_url ? (
                                  <img
                                    src={svc.seller_avatar_url}
                                    alt={svc.seller_username}
                                    className="h-4 w-4 rounded-full object-cover"
                                  />
                                ) : (
                                  <UserIcon className="h-3.5 w-3.5" />
                                )}
                                {svc.seller_username}
                                {svc.seller_badge === "Dev" && (
                                  <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300 ring-1 ring-indigo-400/35">
                                    Dev
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-cyan-400" />~{svc.base_eta_hours} год
                              </span>
                            )}
                            {svc.stock_quantity !== null && svc.stock_quantity !== undefined && (
                              <span className="font-mono text-[11px] text-slate-300">
                                {svc.stock_quantity} шт.
                              </span>
                            )}
                            {svc.reviews_count > 0 && (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                {`${svc.avg_rating.toFixed(1)} (${svc.reviews_count})`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-white/[0.07] px-5 py-4">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-500">
                            {svc.seller_id ? t("Ціна", "Price") : t("від", "from")}
                          </div>
                          <div className="font-mono text-lg font-extrabold text-amber-400 tabular-nums">
                            {formatUsd(svc.min_price_cents)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/services/${svc.slug}`}
                            className="btn-ghost px-2.5 text-xs text-slate-300"
                          >
                            {t("Деталі", "Details")}
                          </Link>
                          <Link
                            to={`/services/${svc.slug}/configure`}
                            className="btn-primary min-h-[36px] px-3.5 py-1.5 text-xs"
                          >
                            {svc.seller_id ? t("Купити", "Buy") : t("Налаштувати", "Configure")}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </TiltServiceCard>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => updateParam("page", String(page - 1))}
                    className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                  >
                    {t("Назад", "Prev")}
                  </button>
                  <span className="font-mono text-xs text-slate-400">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => updateParam("page", String(page + 1))}
                    className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                  >
                    {t("Далі", "Next")}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AnimatedPage>
  );
}
