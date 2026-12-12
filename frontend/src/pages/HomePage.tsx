import { FormEvent, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Flame,
  Lock,
  MessageSquare,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Trophy,
  Zap,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { PRICING_MODEL_LABELS } from "../lib/format";
import { ALL_GAME_SLUGS, getGameVisual } from "../lib/gameVisuals";
import { usePreferences } from "../lib/PreferencesContext";
import type { Game, PaginatedServices, ServiceSummary } from "../lib/types";
import {
  GameCoverImage,
  GameSpotlightCarousel,
  GamesVisualWall,
  TiltServiceCard,
} from "../components/ShowcaseComponents";
import { AnimatedPage, SectionHeading, SkeletonCards } from "../components/UiPrimitives";

const QUICK_POPULAR_PILLS = [
  { slug: "counter-strike-2", label: "CS2" },
  { slug: "valorant", label: "Valorant" },
  { slug: "dota-2", label: "Dota 2" },
  { slug: "world-of-warcraft", label: "World of Warcraft" },
  { slug: "league-of-legends", label: "League of Legends" },
  { slug: "fortnite", label: "Fortnite" },
  { slug: "elden-ring", label: "Elden Ring" },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Налаштуй параметри гри",
    desc: "Обери поточний і бажаний ранг, режим Self-Play або Express та побач точну ціну за секунду.",
    accent: "text-amber-400 border-amber-500/30 bg-amber-500/10",
  },
  {
    step: "02",
    title: "Оплати з захистом угоди",
    desc: "Гроші блокуються платформою й не передаються виконавцю, поки замовлення не виконано на 100%.",
    accent: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
  },
  {
    step: "03",
    title: "Слідкуй за прогресом у чаті",
    desc: "Верифікований Pro-гравець бере замовлення за ~15 хвилин, а ти бачиш кожен етап у реальному часі.",
    accent: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  },
];

const FAQ_ITEMS = [
  {
    q: "Чи безпечно замовляти буст і як захищений мій акаунт?",
    a: "Більшість послуг можна проходити в режимі Self-Play (ви граєте в одній групі з Pro-гравцем без передачі пароля). Якщо обрано режим із передачею акаунта, дані шифруються криптографічним ключем і автоматично знищуються одразу після виконання замовлення.",
  },
  {
    q: "Як швидко виконавець бере замовлення в роботу?",
    a: "Середній час старту після оплати становить 10-20 хвилин. У картці замовлення одразу відкривається живий чат із призначеним Pro-гравцем та трекер прогресу від 0% до 100%.",
  },
  {
    q: "Чи може змінитися ціна після оформлення замовлення?",
    a: "Ні. Конфігуратор прораховує точну вартість з урахуванням усіх опцій і промокоду та фіксує її у вашому замовленні. Жодних прихованих доплат у процесі виконання немає.",
  },
  {
    q: "Що робити, якщо я передумав або хочу повернути кошти?",
    a: "До моменту оплати ви можете скасувати замовлення одним кліком у власному кабінеті. Якщо замовлення вже оплачене, служба підтримки проводить повне або часткове повернення коштів відповідно до прогресу.",
  },
];

type TabFilter = "all" | "shooters" | "moba" | "rpg";

export function HomePage() {
  const navigate = useNavigate();
  const { formatPrice, t } = usePreferences();
  const [heroSearch, setHeroSearch] = useState("");
  const [serviceTab, setServiceTab] = useState<TabFilter>("all");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const { data: games = [] } = useQuery({
    queryKey: ["games"],
    queryFn: () => apiFetch<Game[]>("/catalog/games"),
  });

  const { data: allServicesData, isLoading: servicesLoading } = useQuery({
    queryKey: ["services", "homepage-diverse"],
    queryFn: () => apiFetch<PaginatedServices>("/catalog/services?sort=popular&page_size=36"),
  });

  const trendingServices = useMemo(() => {
    const raw = allServicesData?.items || [];
    if (raw.length === 0) return [];

    const filtered = raw.filter((s) => {
      if (serviceTab === "all") return true;
      return getGameVisual(s.game_slug, s.game_name).categoryGroup === serviceTab;
    });

    const seenGames = new Set<string>();
    const diverseFirst: ServiceSummary[] = [];
    const remainder: ServiceSummary[] = [];

    const priorityOrder = [
      "counter-strike-2",
      "valorant",
      "dota-2",
      "world-of-warcraft",
      "league-of-legends",
      "fortnite",
      "apex-legends",
      "genshin-impact",
      "gta-5-online",
    ];
    const sorted = [...filtered].sort((a, b) => {
      const ia = priorityOrder.indexOf(a.game_slug);
      const ib = priorityOrder.indexOf(b.game_slug);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });

    for (const s of sorted) {
      if (!seenGames.has(s.game_slug)) {
        seenGames.add(s.game_slug);
        diverseFirst.push(s);
      } else {
        remainder.push(s);
      }
    }

    return [...diverseFirst, ...remainder].slice(0, 6);
  }, [allServicesData, serviceTab]);

  const onHeroSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = heroSearch.trim();
    if (q) navigate(`/catalog?q=${encodeURIComponent(q)}`);
    else navigate("/catalog");
  };

  return (
    <AnimatedPage className="space-y-14 sm:space-y-16">

      <section className="space-y-7">
        <div className="card-gamer relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10 sm:py-10">
          <div
            aria-hidden="true"
            className="bg-tactical-grid pointer-events-none absolute inset-0 opacity-55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-64"
            style={{
              background:
                "radial-gradient(60% 80% at 50% 0%, rgba(245, 158, 11, 0.14), rgba(255, 255, 255, 0.04) 48%, transparent 80%)",
            }}
          />

          <div className="relative z-10 mx-auto max-w-4xl space-y-5 text-center">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="flex flex-wrap items-center justify-center gap-2.5"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {t("P2P-маркетплейс з Escrow-захистом", "P2P Marketplace with Escrow Protection")}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3.5 py-1 text-xs font-semibold text-amber-300">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                {games.length || ALL_GAME_SLUGS.length} топових онлайн-ігор
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.04 }}
              className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.08]"
            >
              {t("Купуй і продавай ігрові цінності", "Buy and sell gaming assets")}{" "}
              <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
                {t("напряму між гравцями", "directly player-to-player")}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08 }}
              className="mx-auto max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base"
            >
              {t(
                "Акаунти, Valorant Points, скіни CS2, золото WoW, V-Bucks, Robux та професійний буст з миттєвою автовидачею та Escrow-захистом кожної угоди.",
                "Accounts, Valorant Points, CS2 skins, WoW gold, V-Bucks, Robux, and pro boosting with instant delivery and Escrow trade protection."
              )}
            </motion.p>

            <motion.form
              onSubmit={onHeroSearch}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.12 }}
              className="mx-auto flex max-w-2xl flex-col gap-2 rounded-2xl border border-white/15 bg-black/85 p-2 shadow-2xl sm:flex-row sm:rounded-full"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-3 h-4 w-4 text-amber-400" />
                <input
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder={t(
                    "Знайди лот: Valorant Points, Акаунт, CS2 скіни, Золото, Буст...",
                    "Search offer: Valorant Points, Account, CS2 Skins, Gold, Boost..."
                  )}
                  aria-label="Пошук послуги"
                  className="w-full rounded-full bg-transparent py-2.5 pl-11 pr-3 text-sm text-white placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-amber-400/40"
                />
              </div>
              <button type="submit" className="btn-primary shrink-0 px-6 py-2.5">
                {t("Знайти", "Search")}
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.form>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {QUICK_POPULAR_PILLS.map((p) => (
                <Link
                  key={p.slug}
                  to={`/catalog?game=${p.slug}`}
                  className="rounded-full border border-white/15 bg-black/55 px-3.5 py-1 text-xs font-medium text-slate-200 transition hover:border-amber-400/55 hover:bg-amber-500/10 hover:text-amber-200"
                >
                  {p.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div id="games-showcase" className="scroll-mt-24">
          <GameSpotlightCarousel games={games} />
        </div>
      </section>

      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            eyebrow={t("Бестселери платформи", "Marketplace Trending")}
            title={t("Популярні пропозиції та послуги", "Popular Offers & Services")}
            description={t(
              "Налаштуй параметри або купуй товари з миттєвою автовидачею у вибраній валюті",
              "Configure boosts or purchase instant-delivery offers in your chosen currency"
            )}
          />

          <div className="flex flex-wrap gap-1.5 rounded-full border border-white/10 bg-black/75 p-1.5 backdrop-blur">
            {(
              [
                ["all", t("Усі хіти", "All hits")],
                ["shooters", t("Шутери", "Shooters")],
                ["moba", "MOBA"],
                ["rpg", t("MMO та RPG", "MMO & RPG")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setServiceTab(key)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  serviceTab === key
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {servicesLoading ? (
          <SkeletonCards count={6} />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {trendingServices.map((svc) => {
              const vis = getGameVisual(svc.game_slug, svc.game_name);
              return (
                <TiltServiceCard key={svc.id}>
                  <div>
                    <div className="relative h-44 w-full overflow-hidden">
                      <GameCoverImage
                        slug={svc.game_slug}
                        name={svc.game_name}
                        className="h-full w-full"
                        imgClassName="transition duration-300 group-hover:brightness-110"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface via-surface/35 to-transparent" />

                      <div className="absolute left-4 right-4 top-3 flex items-center justify-between gap-2">
                        <span
                          className={`rounded-lg border bg-black/85 px-2.5 py-0.5 font-mono text-[11px] font-bold ${vis.badgeClass}`}
                        >
                          {svc.game_name}
                        </span>
                        <span className="rounded-lg border border-white/15 bg-black/85 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                          {PRICING_MODEL_LABELS[svc.pricing_model] || svc.pricing_model}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 pt-3">
                      <Link
                        to={`/services/${svc.slug}`}
                        className="line-clamp-1 text-lg font-bold text-white transition hover:text-amber-300"
                      >
                        {svc.title}
                      </Link>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-400">
                        {svc.short_description}
                      </p>

                      <div className="mt-3 flex items-center gap-3 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-cyan-400" />~{svc.base_eta_hours} год
                        </span>
                        {svc.reviews_count > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {svc.avg_rating.toFixed(1)} ({svc.reviews_count})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.07] px-5 py-4">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Вартість від
                      </div>
                      <div className="font-mono text-xl font-extrabold text-amber-400 tabular-nums">
                        {formatPrice(svc.min_price_cents)}
                      </div>
                    </div>
                    <Link
                      to={`/services/${svc.slug}/configure`}
                      className="btn-primary min-h-[38px] px-4 py-2 text-xs"
                    >
                      Налаштувати
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </TiltServiceCard>
              );
            })}
          </div>
        )}
      </section>

      <section className="cv-auto">
        <GamesVisualWall games={games} />
      </section>

      <section className="cv-auto grid gap-5 md:grid-cols-3">
        {HOW_IT_WORKS.map((item) => (
          <div key={item.step} className="card-gamer relative overflow-hidden p-6">
            <div className="mb-4 flex items-center justify-between">
              <span
                className={`rounded-xl border px-3 py-1 font-mono text-xs font-bold ${item.accent}`}
              >
                Крок {item.step}
              </span>
              <Zap className="h-4 w-4 text-slate-500" />
            </div>
            <h3 className="text-base font-bold text-white">{item.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{item.desc}</p>
          </div>
        ))}
      </section>

      <section id="why-gametrade" className="cv-auto scroll-mt-24 space-y-6">
        <SectionHeading
          eyebrow="Стандарти платформи"
          title="Створено для максимальної довіри та комфорту"
          description="Прозора ціна до оплати, прямий зв'язок із Pro-виконавцем і захист акаунта на кожному етапі"
        />

        <div className="grid gap-5 md:grid-cols-3">
          <div className="card-gamer relative overflow-hidden p-6 md:col-span-2">
            <div className="grid items-center gap-6 sm:grid-cols-[1.1fr_0.9fr]">
              <div className="space-y-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                  <Sliders className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-white">
                  Інтерактивний калькулятор без прихованих доплат
                </h3>
                <p className="text-sm leading-relaxed text-slate-400">
                  Обирай потрібний ранг, кількість боїв, гру в паті (Self-Play) чи Express-чергу.
                  Вартість і час виконання оновлюються миттєво, а промокод{" "}
                  <code className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-xs text-amber-300">
                    WELCOME10
                  </code>{" "}
                  дає -10% на перше замовлення.
                </p>
              </div>

              <div className="space-y-2 rounded-2xl border border-white/10 bg-canvas/85 p-4 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>Рейтинг: Ascendant I → Immortal I</span>
                  <span className="font-mono text-white">{formatPrice(4800)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Гра в паті (Self-Play)</span>
                  <span className="font-mono text-cyan-300">+{formatPrice(1440)}</span>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span>Промокод WELCOME10</span>
                  <span className="font-mono">-{formatPrice(624)}</span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold text-white">
                  <span>До сплати</span>
                  <span className="font-mono text-amber-400">{formatPrice(5616)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="card-gamer space-y-3 p-6">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white">Zero-Retention захист даних</h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Дані доступу шифруються криптографічним ключем і автоматично стираються з бази одразу
              після завершення замовлення.
            </p>
          </div>

          <div className="card-gamer space-y-3 p-6">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
              <MessageSquare className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white">Прямий Live-чат із виконавцем</h3>
            <p className="text-sm leading-relaxed text-slate-400">
              Узгоджуй зручний графік гри та отримуй миттєві сповіщення про кожен етап виконання
              без перезавантаження сторінки.
            </p>
          </div>

          <div className="card-gamer flex flex-col justify-between gap-4 p-6 md:col-span-2 sm:flex-row sm:items-center">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <Trophy className="h-4 w-4" />
                Перевірений склад виконавців
              </div>
              <h3 className="text-lg font-bold text-white">
                Лише верифіковані гравці рангів Immortal, Radiant, FACEIT 10 та Gladiator
              </h3>
              <p className="text-sm text-slate-400">
                Кошти резервуються системою безпеки й виплачуються виконавцю лише після повного
                виконання замовлення.
              </p>
            </div>
            <Link to="/catalog" className="btn-primary shrink-0 px-6 py-3">
              Перейти в каталог
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="cv-auto mx-auto max-w-3xl space-y-6">
        <div className="text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Часті запитання
          </span>
          <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
            Усе, що варто знати перед замовленням
          </h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="card-gamer overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-white sm:text-base"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-amber-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22 }}
                    >
                      <div className="border-t border-white/[0.06] px-5 py-4 text-sm leading-relaxed text-slate-300">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card-gamer cv-auto relative overflow-hidden rounded-3xl border-amber-500/30 p-8 text-center sm:p-12">
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-black/40 px-3 py-1 text-xs font-semibold text-amber-300">
            <Flame className="h-3.5 w-3.5" />
            Знижка -10% за промокодом WELCOME10
          </div>
          <h2 className="text-2xl font-extrabold text-white sm:text-4xl">
            Готовий підняти свій ігровий рівень уже сьогодні?
          </h2>
          <p className="text-sm text-slate-300 sm:text-base">
            Обирай будь-яку з {games.length || ALL_GAME_SLUGS.length} популярних ігор, налаштовуй
            опції онлайн та стартуй за лічені хвилини.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/catalog" className="btn-primary px-7 py-3">
              Відкрити каталог пропозицій
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/sell" className="btn-secondary px-7 py-3">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Продати товар або акаунт
            </Link>
          </div>
        </div>
      </section>
    </AnimatedPage>
  );
}
