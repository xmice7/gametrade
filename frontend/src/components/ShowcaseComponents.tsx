import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gamepad2,
  Search,
  Sliders,
  Sparkles,
  X,
} from "lucide-react";
import {
  ALL_GAME_SLUGS,
  CAROUSEL_FEATURED_SLUGS,
  GAME_VISUAL_MAP,
  getGameVisual,
} from "../lib/gameVisuals";
import { usePreferences } from "../lib/PreferencesContext";
import type { Game, ServiceSummary } from "../lib/types";
import { cn } from "./UiPrimitives";

export function GameCoverImage({
  slug,
  name,
  className,
  imgClassName,
}: {
  slug?: string | null;
  name?: string | null;
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const vis = getGameVisual(slug, name);

  useEffect(() => {
    setFailed(false);
  }, [slug, vis.coverUrl]);

  return (
    <div className={cn("relative overflow-hidden bg-elevated", className)}>
      {!failed ? (
        <img
          src={vis.coverUrl}
          alt={name || vis.displayName || slug || "Game cover"}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={cn("h-full w-full object-cover", imgClassName)}
        />
      ) : (
        <div
          className={cn(
            "flex h-full w-full items-center justify-center bg-gradient-to-br",
            vis.gradient
          )}
        >
          <span className="font-display text-2xl tracking-wider text-white/75">{vis.code}</span>
        </div>
      )}
    </div>
  );
}

export function GameSpotlightCarousel({ games }: { games: Game[] }) {
  const { formatPrice, t } = usePreferences();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const items = useMemo(() => {
    const bySlug = new Map(games.map((g) => [g.slug, g]));
    return CAROUSEL_FEATURED_SLUGS.map((slug) => {
      const apiGame = bySlug.get(slug);
      const vis = GAME_VISUAL_MAP[slug];
      return {
        slug,
        name: apiGame?.name || vis?.displayName || slug,
        description: apiGame?.description || vis?.tagline || null,
      };
    });
  }, [games]);

  const count = items.length;
  const safeIdx = activeIndex % count;
  const prevIdx = (safeIdx - 1 + count) % count;
  const nextIdx = (safeIdx + 1) % count;
  const activeGame = items[safeIdx];
  const activeVis = getGameVisual(activeGame.slug, activeGame.name);

  useEffect(() => {
    if (paused || count <= 1) return;
    const id = setInterval(() => {
      setActiveIndex((i) => (i + 1) % count);
    }, 5000);
    return () => clearInterval(id);
  }, [paused, count]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") setActiveIndex((i) => (i - 1 + count) % count);
      if (e.key === "ArrowRight") setActiveIndex((i) => (i + 1) % count);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [count]);

  const step = (dir: -1 | 1) => setActiveIndex((i) => (i + dir + count) % count);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="card-gamer relative overflow-hidden rounded-3xl px-4 py-7 sm:px-8 sm:py-9"
    >

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(65% 48% at 50% 0%, ${activeVis.glowRgba}, transparent 72%), radial-gradient(680px circle at 50% 44%, ${activeVis.glowRgba}, transparent 72%)`,
        }}
      />

      <div className="relative z-10 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/80 px-3 py-1 text-xs font-semibold text-amber-300">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            {t("Витрина хітів", "Featured")} · {safeIdx + 1} / {count}
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {t("Головні ігрові всесвіти", "Top gaming universes")}
          </h2>
          <p className="text-sm text-slate-300">
            {t(
              "Гортай карусель або клікай на сусідні картки, щоб миттєво перейти до пропозицій",
              "Browse the carousel or click adjacent cards to jump straight to offers"
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Попередня гра"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/75 text-slate-200 transition hover:border-amber-400/60 hover:text-white active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Наступна гра"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/75 text-slate-200 transition hover:border-amber-400/60 hover:text-white active:scale-95"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <Link to="/catalog" className="btn-secondary ml-1 min-h-[40px] py-2 text-xs">
            {t("Усі", "All")} {games.length || ALL_GAME_SLUGS.length} {t("ігор", "games")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div
        className="relative z-10 mx-auto flex h-[340px] max-w-6xl items-center justify-center sm:h-[430px] lg:h-[490px]"
        style={{ perspective: "1600px" }}
      >
        {[
          { idx: prevIdx, pos: "left" as const },
          { idx: safeIdx, pos: "center" as const },
          { idx: nextIdx, pos: "right" as const },
        ].map(({ idx, pos }) => {
          const g = items[idx];
          const vis = getGameVisual(g.slug, g.name);
          const isCenter = pos === "center";
          return (
            <motion.div
              key={`${g.slug}-${pos}`}
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{
                opacity: isCenter ? 1 : 0.52,
                scale: isCenter ? 1 : 0.8,
                x: pos === "center" ? "0%" : pos === "left" ? "-55%" : "55%",
                rotateY: pos === "center" ? 0 : pos === "left" ? 20 : -20,
                zIndex: isCenter ? 30 : 10,
              }}
              transition={{ type: "spring", stiffness: 230, damping: 26 }}
              drag={isCenter ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={(_, info) => {
                if (!isCenter) return;
                if (info.offset.x < -60) step(1);
                else if (info.offset.x > 60) step(-1);
              }}
              onClick={() => {
                if (!isCenter) setActiveIndex(idx);
              }}
              style={
                isCenter
                  ? { boxShadow: `0 25px 70px -18px ${vis.glowRgba}, 0 18px 40px -15px rgba(0,0,0,0.8)` }
                  : undefined
              }
              className={cn(
                "absolute w-[95%] overflow-hidden rounded-3xl border sm:w-[85%] lg:w-[74%]",
                isCenter
                  ? "cursor-grab border-white/25 bg-canvas active:cursor-grabbing"
                  : "hidden cursor-pointer border-white/10 bg-canvas/90 hover:opacity-80 md:block"
              )}
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden">
                <GameCoverImage
                  slug={g.slug}
                  name={g.name}
                  className="h-full w-full"
                  imgClassName={cn(
                    "transition-opacity duration-300",
                    isCenter ? "opacity-100" : "opacity-80 brightness-75"
                  )}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas via-canvas/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas/90 via-canvas/25 to-transparent" />

                <div className="absolute left-4 right-4 top-4 flex flex-wrap items-center justify-between gap-2 sm:left-6 sm:right-6 sm:top-5">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-xl border bg-black/85 px-3 py-1 font-mono text-xs font-bold",
                      vis.badgeClass
                    )}
                  >
                    {vis.genre}
                  </span>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/85 px-3 py-1 text-xs font-semibold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {vis.demandBadge}
                </span>
                </div>

                <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-end justify-between gap-4 sm:inset-x-6 sm:bottom-6">
                  <div className="max-w-lg space-y-1.5">
                    <div className="inline-flex items-center gap-2">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-400">
                        {t("від", "from")} {formatPrice(vis.startingPriceCents)}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-xs text-slate-300">Миттєвий старт</span>
                    </div>
                    <h3 className="font-display text-2xl tracking-wide text-white drop-shadow sm:text-4xl">
                      {g.name}
                    </h3>
                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
                      {vis.tagline}
                    </p>
                  </div>

                  {isCenter && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/catalog?game=${g.slug}`}
                        className="btn-primary shrink-0 px-5 py-2.5 text-xs sm:text-sm"
                      >
                        Обрати послугу
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        to={`/catalog?game=${g.slug}`}
                        className="btn-secondary hidden shrink-0 bg-black/75 px-4 py-2.5 text-xs sm:inline-flex"
                      >
                        <Sliders className="h-3.5 w-3.5 text-amber-400" />
                        Калькулятор
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="no-scrollbar relative z-10 mt-6 flex items-center justify-start gap-2.5 overflow-x-auto pb-1 lg:justify-center">
        {items.map((g, idx) => {
          const selected = idx === safeIdx;
          return (
            <button
              key={g.slug}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Обрати ${g.name}`}
              className={cn(
                "group relative h-12 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border transition duration-200 sm:h-14 sm:w-24",
                selected
                  ? "border-amber-400 ring-2 ring-amber-400/40"
                  : "border-white/10 opacity-55 hover:border-white/30 hover:opacity-95"
              )}
            >
              <GameCoverImage slug={g.slug} name={g.name} className="h-full w-full" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
              <span className="pointer-events-none absolute inset-x-1 bottom-1 truncate text-center text-[10px] font-bold text-white">
                {g.name}
              </span>
              {selected && !paused && (
                <motion.span
                  key={`prog-${g.slug}-${safeIdx}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 5, ease: "linear" }}
                  style={{ transformOrigin: "left center" }}
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-amber-400"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TiltServiceCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const spotRef = useRef<HTMLDivElement>(null);

  const rotateX = useSpring(useTransform(y, [0, 1], [4.5, -4.5]), { stiffness: 260, damping: 24 });
  const rotateY = useSpring(useTransform(x, [0, 1], [-4.5, 4.5]), { stiffness: 260, damping: 24 });

  return (
    <div style={{ perspective: "1100px" }} className="h-full">
      <motion.div
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const localX = e.clientX - r.left;
          const localY = e.clientY - r.top;
          x.set(localX / r.width);
          y.set(localY / r.height);
          const el = spotRef.current;
          if (el) {
            el.style.opacity = "1";
            el.style.background = `radial-gradient(320px circle at ${localX}px ${localY}px, rgba(245, 158, 11, 0.14), transparent 65%)`;
          }
        }}
        onMouseLeave={() => {
          x.set(0.5);
          y.set(0.5);
          if (spotRef.current) {
            spotRef.current.style.opacity = "0";
          }
        }}
        className={cn(
          "card-gamer group relative flex h-full flex-col justify-between overflow-hidden transition-colors duration-200 hover:border-amber-400/50",
          className
        )}
      >
        <div
          ref={spotRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-200"
        />
        <div className="relative z-20 flex h-full flex-col justify-between">{children}</div>
      </motion.div>
    </div>
  );
}

export function GamesVisualWall({ games }: { games: Game[] }) {
  const { formatPrice, t } = usePreferences();
  const [genre, setGenre] = useState<"all" | "shooters" | "moba" | "rpg" | "strategy">("all");
  const [showAll, setShowAll] = useState(false);

  const mergedGames = useMemo(() => {
    const bySlug = new Map(games.map((g) => [g.slug, g]));
    const seen = new Set<string>();
    const list: Array<{ slug: string; name: string }> = [];

    for (const slug of ALL_GAME_SLUGS) {
      const apiGame = bySlug.get(slug);
      list.push({ slug, name: apiGame?.name || GAME_VISUAL_MAP[slug].displayName });
      seen.add(slug);
    }
    for (const g of games) {
      if (!seen.has(g.slug)) {
        list.push({ slug: g.slug, name: g.name });
      }
    }
    return list;
  }, [games]);

  const filtered = useMemo(() => {
    return mergedGames.filter((g) => {
      if (genre === "all") return true;
      return getGameVisual(g.slug, g.name).categoryGroup === genre;
    });
  }, [mergedGames, genre]);

  const visible = showAll || genre !== "all" ? filtered : filtered.slice(0, 12);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Gamepad2 className="h-3.5 w-3.5" />
            {t("Повна ігрова бібліотека", "Full Game Library")}
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {t(`Усі ${mergedGames.length} ігор в одному місці`, `All ${mergedGames.length} games in one place`)}
          </h2>
          <p className="text-sm text-slate-400">
            {t(
              "Обирай гру за жанром, щоб відкрити акаунти, валюту, скіни та послуги",
              "Filter by genre to explore accounts, currency, skins, and boosts"
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-full border border-white/10 bg-black/75 p-1.5 backdrop-blur">
          {(
            [
              ["all", `${t("Усі", "All")} (${mergedGames.length})`],
              ["shooters", t("Шутери", "Shooters")],
              ["moba", "MOBA"],
              ["rpg", t("MMO та RPG", "MMO & RPG")],
              ["strategy", t("Симулятори та інше", "Sims & More")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setGenre(key)}
              className={cn(
                "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                genre === key
                  ? "bg-amber-500 text-slate-950 shadow"
                  : "text-slate-300 hover:text-white"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visible.map((g) => {
          const vis = getGameVisual(g.slug, g.name);
          return (
            <Link
              key={g.slug}
              to={`/catalog?game=${g.slug}`}
              className="card-gamer group relative block overflow-hidden transition-[transform,border-color] duration-200 hover:-translate-y-1 hover:border-amber-400/50"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden">
                <GameCoverImage
                  slug={g.slug}
                  name={g.name}
                  className="h-full w-full"
                  imgClassName="transition-opacity duration-200 group-hover:brightness-110"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-transparent" />
                <span
                  className={cn(
                    "absolute left-3 top-3 rounded-lg border bg-black/85 px-2 py-0.5 font-mono text-[10px] font-bold",
                    vis.badgeClass
                  )}
                >
                  {vis.genre}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate font-bold text-white transition group-hover:text-amber-300">
                    {g.name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-mono font-semibold text-amber-400">
                      {t("від", "from")} {formatPrice(vis.startingPriceCents)}
                    </span>
                  </div>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-canvas text-slate-300 transition group-hover:border-amber-400/50 group-hover:text-amber-300">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {genre === "all" && filtered.length > 12 && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setShowAll((s) => !s)}
            className="btn-secondary px-6 py-2.5 text-xs font-semibold"
          >
            {showAll ? "Згорнути список" : `Показати всі ${filtered.length} ігор`}
          </button>
        </div>
      )}
    </div>
  );
}

export function CommandSearchModal({
  open,
  onClose,
  games,
  services,
}: {
  open: boolean;
  onClose: () => void;
  games: Game[];
  services: ServiceSummary[];
}) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  useEffect(() => {
    if (open) setQ("");
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const fallbackGames = useMemo(() => {
    if (games.length > 0) return games.map((g) => ({ id: g.id, slug: g.slug, name: g.name }));
    return ALL_GAME_SLUGS.map((slug) => ({
      id: slug,
      slug,
      name: GAME_VISUAL_MAP[slug].displayName,
    }));
  }, [games]);

  const matchedGames = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return fallbackGames.slice(0, 8);
    return fallbackGames.filter((g) => g.name.toLowerCase().includes(term)).slice(0, 8);
  }, [fallbackGames, q]);

  const matchedServices = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return services.slice(0, 5);
    return services
      .filter(
        (s) =>
          s.title.toLowerCase().includes(term) ||
          s.game_name.toLowerCase().includes(term)
      )
      .slice(0, 6);
  }, [services, q]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-16 backdrop-blur-sm sm:pt-24"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="card-gamer w-full max-w-2xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
              <Search className="h-5 w-5 text-amber-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Швидкий пошук гри або послуги (CS2, Valorant, Mythic+, MMR...)"
                className="flex-1 rounded-lg bg-transparent px-2 py-1 text-sm text-white placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-amber-400/40"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрити пошук"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[65vh] space-y-5 overflow-y-auto p-4">
              <div>
                <div className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Ігри ({matchedGames.length})
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {matchedGames.map((g) => {
                    const vis = getGameVisual(g.slug, g.name);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/catalog?game=${g.slug}`);
                        }}
                        className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.06] bg-canvas/70 p-2 text-left transition hover:border-amber-400/45 hover:bg-elevated"
                      >
                        <GameCoverImage slug={g.slug} name={g.name} className="h-10 w-14 shrink-0 rounded-lg" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-white">{g.name}</div>
                          <div className="truncate text-[11px] text-slate-400">{vis.genre}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {matchedServices.length > 0 && (
                <div>
                  <div className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Послуги
                  </div>
                  <div className="space-y-1.5">
                    {matchedServices.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/services/${s.slug}/configure`);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-canvas/70 px-3 py-2.5 text-left transition hover:border-amber-400/45 hover:bg-elevated"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-white">{s.title}</div>
                          <div className="text-xs text-slate-400">{s.game_name}</div>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-amber-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
