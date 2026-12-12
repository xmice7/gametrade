import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Check,
  ChevronDown,
  Code2,
  Coins,
  CreditCard,
  Globe,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User as UserIcon,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { usePreferences } from "../lib/PreferencesContext";
import { apiFetch } from "../lib/api";
import { CURRENCY_META, formatDateTime, type AppCurrency } from "../lib/format";
import type { AppNotification, Game, PaginatedServices } from "../lib/types";
import { CommandSearchModal } from "./ShowcaseComponents";

const MINI_EMBLEM_PATH =
  "M58 58 H182 C202 58 216 74 220 96 L228 148 C231 169 216 186 196 186 C183 186 172 178 164 166 L152 148 H88 L76 166 C68 178 57 186 44 186 C24 186 9 169 12 148 L20 96 C24 74 38 58 58 58 Z M126 84 L96 122 H118 L112 152 L144 114 H122 L126 84 Z";

function BrandKeycapLogo({ size = "md" }: { size?: "md" | "sm" }) {
  const boxCls = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const svgCls = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span className={`gt-mini-keycap ${boxCls} shrink-0 transition active:scale-95`}>
      <svg viewBox="0 0 240 240" className={svgCls} aria-hidden="true">
        <defs>
          <linearGradient id="gtNavGrad" x1={0} y1={40} x2={0} y2={200} gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffffff" />
            <stop offset={0.6} stopColor="#fde68a" />
            <stop offset={1} stopColor="#cbd5e1" />
          </linearGradient>
        </defs>
        <path d={MINI_EMBLEM_PATH} fill="url(#gtNavGrad)" fillRule="evenodd" />
      </svg>
      <span
        aria-hidden="true"
        className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.9)]"
      />
    </span>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const { lang, setLang, currency, setCurrency, fxInfo, t } = usePreferences();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const profileWrapRef = useRef<HTMLDivElement>(null);

  const { data: games = [] } = useQuery({
    queryKey: ["games"],
    queryFn: () => apiFetch<Game[]>("/catalog/games"),
  });

  const { data: topServices } = useQuery({
    queryKey: ["services", "quick-search"],
    queryFn: () => apiFetch<PaginatedServices>("/catalog/services?sort=popular&page_size=24"),
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: () => apiFetch<AppNotification[]>("/notifications"),
    enabled: Boolean(user),
    refetchInterval: 20000,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (profileWrapRef.current && !profileWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setLangOpen(false);
        setCurrencyOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch("/notifications/read-all", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markOneMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const handleLogout = async () => {
    setMenuOpen(false);
    setMobileNavOpen(false);
    await logout();
    navigate("/");
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
      isActive
        ? "border border-amber-500/35 bg-amber-500/15 text-amber-300"
        : "border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white"
    }`;

  return (
    <div className="relative flex min-h-screen flex-col bg-canvas text-slate-100">

      <div aria-hidden="true" className="gt-app-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="gt-app-beam" />
        <div className="gt-app-vignette absolute inset-0" />
      </div>

      <CommandSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        games={games}
        services={topServices?.items || []}
      />

      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-black/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 sm:gap-4">
            <Link to="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <BrandKeycapLogo />
              <span className="font-display tracking-wide">
                Game<span className="text-amber-400">Trade</span>
              </span>
            </Link>

            <nav aria-label="Основна навігація" className="hidden items-center gap-1 md:flex">
              <NavLink to="/catalog" className={navLinkClass}>
                {t("Каталог", "Catalog")}
              </NavLink>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 text-xs text-slate-400 transition hover:border-amber-400/50 hover:text-slate-100"
                aria-label="Відкрити швидкий пошук"
              >
                <Search className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden lg:inline">{t("Пошук по 28 іграх...", "Search 28 games...")}</span>
                <kbd className="hidden rounded border border-white/10 bg-surface px-1.5 py-0.5 font-mono text-[10px] text-slate-400 xl:inline">
                  Ctrl K
                </kbd>
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">

            {user && (
              <nav aria-label="Кабінет P2P" className="hidden items-center gap-1 lg:flex">
                <NavLink to="/orders" className={navLinkClass}>
                  <ShoppingBag className="h-3.5 w-3.5" />
                  {t("Покупки", "Purchases")}
                </NavLink>
                <NavLink to="/sales" className={navLinkClass}>
                  <Store className="h-3.5 w-3.5" />
                  {t("Продажі", "Sales")}
                </NavLink>
                <NavLink to="/messages" className={navLinkClass}>
                  <MessageSquare className="h-3.5 w-3.5" />
                  {t("Повідомлення", "Messages")}
                </NavLink>
                <NavLink to="/finances" className={navLinkClass}>
                  <Wallet className="h-3.5 w-3.5" />
                  {t("Фінанси", "Finances")}
                </NavLink>
                {user.role === "administrator" && (
                  <NavLink to="/admin" className={navLinkClass}>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    {t("Адмін", "Admin")}
                  </NavLink>
                )}
              </nav>
            )}

            {!user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => setCurrency(currency === "UAH" ? "USD" : currency === "USD" ? "EUR" : "UAH")}
                  className="flex h-9 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-black/60 px-3 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50"
                  title={t("Змінити валюту", "Switch currency")}
                >
                  {CURRENCY_META[currency].symbol} {currency}
                </button>
                <button
                  type="button"
                  onClick={() => setLang(lang === "uk" ? "en" : "uk")}
                  className="flex h-9 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-black/60 px-3 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50"
                  title={t("Змінити мову", "Switch language")}
                >
                  {lang === "uk" ? "UA" : "EN"}
                </button>
                <Link to="/sell" className="btn-secondary min-h-[38px] px-4 py-1.5 text-xs">
                  <Plus className="h-3.5 w-3.5 text-amber-400" />
                  {t("Продати", "Sell")}
                </Link>
                <Link to="/login" className="btn-secondary min-h-[38px] px-4 py-1.5 text-sm">
                  {t("Увійти", "Log in")}
                </Link>
                <Link to="/register" className="btn-primary min-h-[38px] px-4 py-1.5 text-sm">
                  {t("Реєстрація", "Sign up")}
                </Link>
              </div>
            ) : (
              <>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen((p) => !p);
                      setMenuOpen(false);
                    }}
                    className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-slate-300 transition hover:border-amber-500/45 hover:text-white"
                    aria-label="Сповіщення"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-950">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="card-panel absolute right-0 mt-2 w-80 p-3 shadow-2xl">
                      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {t("Сповіщення", "Notifications")}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markAllMutation.mutate()}
                            className="text-xs font-medium text-amber-400 hover:underline"
                          >
                            {t("Прочитати всі", "Read all")}
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <p className="py-5 text-center text-xs text-slate-500">
                            {t("Сповіщень поки немає", "No notifications yet")}
                          </p>
                        ) : (
                          notifications.slice(0, 10).map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                if (!n.is_read) markOneMutation.mutate(n.id);
                                setNotifOpen(false);
                                if (n.order_id) navigate(`/orders/${n.order_id}`);
                              }}
                              className={`w-full rounded-xl border p-2.5 text-left transition ${
                                n.is_read
                                  ? "border-transparent bg-canvas/50 text-slate-400 hover:bg-elevated"
                                  : "border-amber-500/30 bg-amber-500/10 text-slate-100"
                              }`}
                            >
                              <div className="text-xs font-semibold">{n.title}</div>
                              <div className="mt-0.5 text-xs text-slate-300">{n.body}</div>
                              <div className="mt-1 text-[10px] text-slate-500">
                                {formatDateTime(n.created_at)}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div ref={profileWrapRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen((p) => !p);
                      setNotifOpen(false);
                    }}
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-black/60 pl-1.5 pr-3 text-sm transition hover:border-amber-500/45"
                  >
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.username}
                        className="h-7 w-7 rounded-full object-cover ring-1 ring-amber-400/50"
                      />
                    ) : (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-amber-400/25 to-orange-500/25 text-xs font-bold uppercase text-amber-300 ring-1 ring-amber-400/40">
                        {user.username.slice(0, 2)}
                      </span>
                    )}
                    <span className="hidden max-w-24 truncate font-medium sm:inline">
                      {user.username}
                    </span>
                    {user.badge === "Dev" && (
                      <span className="hidden items-center gap-0.5 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300 ring-1 ring-indigo-400/35 sm:inline-flex">
                        <Code2 className="h-2.5 w-2.5" />
                        Dev
                      </span>
                    )}
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  </button>

                  {menuOpen && (
                    <div className="card-panel absolute right-0 mt-2 w-64 overflow-hidden p-1.5 shadow-2xl">

                      <div className="flex items-center gap-3 px-3 py-2">
                        {user.avatar_url ? (
                          <img
                            src={user.avatar_url}
                            alt={user.username}
                            className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-amber-400/50"
                          />
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400/25 to-orange-500/25 text-xs font-bold uppercase text-amber-300 ring-1 ring-amber-400/40">
                            {user.username.slice(0, 2)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-white">
                              {user.username}
                            </span>
                            {user.badge === "Dev" && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300 ring-1 ring-indigo-400/35">
                                <Code2 className="h-2.5 w-2.5" />
                                Dev
                              </span>
                            )}
                          </div>
                          <Link
                            to="/profile"
                            onClick={() => setMenuOpen(false)}
                            className="mt-0.5 flex items-center gap-1 text-xs text-amber-300 hover:underline"
                          >
                            <UserIcon className="h-3.5 w-3.5" />
                            {t("Профіль", "Profile")}
                          </Link>
                        </div>
                      </div>

                      <div className="my-1 border-t border-white/10" />

                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setLangOpen((v) => !v);
                            setCurrencyOpen(false);
                          }}
                          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-200 transition hover:bg-elevated"
                        >
                          <span className="flex items-center gap-2">
                            <Globe className="h-4 w-4 text-cyan-400" />
                            <span>{lang === "uk" ? "Українською" : "English"}</span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                              langOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {langOpen && (
                          <div className="space-y-1 bg-black/50 px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setLang("uk");
                                setLangOpen(false);
                              }}
                              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                            >
                              <span>Українська (UA)</span>
                              {lang === "uk" && <Check className="h-3.5 w-3.5 text-amber-400" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setLang("en");
                                setLangOpen(false);
                              }}
                              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                            >
                              <span>English (EN)</span>
                              {lang === "en" && <Check className="h-3.5 w-3.5 text-amber-400" />}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="my-1 border-t border-white/10" />

                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setCurrencyOpen((v) => !v);
                            setLangOpen(false);
                          }}
                          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-200 transition hover:bg-elevated"
                        >
                          <span className="flex items-center gap-2">
                            <Coins className="h-4 w-4 text-amber-400" />
                            <span>
                              {lang === "en"
                                ? CURRENCY_META[currency].labelEn
                                : CURRENCY_META[currency].labelUk}
                            </span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                              currencyOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {currencyOpen && (
                          <div className="space-y-1 bg-black/50 px-2 py-1.5">
                            {(["UAH", "USD", "EUR"] as AppCurrency[]).map((code) => (
                              <button
                                key={code}
                                type="button"
                                onClick={() => {
                                  setCurrency(code);
                                  setCurrencyOpen(false);
                                }}
                                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                              >
                                <span>
                                  {lang === "en"
                                    ? CURRENCY_META[code].labelEn
                                    : CURRENCY_META[code].labelUk}
                                </span>
                                {currency === code && (
                                  <Check className="h-3.5 w-3.5 text-amber-400" />
                                )}
                              </button>
                            ))}
                            <div className="mt-1 border-t border-white/10 px-2.5 pt-1.5 text-[10px] leading-tight text-slate-400">
                              <div>
                                1$ = {fxInfo.uahPerUsd.toFixed(2)} ₴ · 1€ = {fxInfo.uahPerEur.toFixed(2)} ₴
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="my-1 border-t border-white/10" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-300 transition hover:bg-rose-500/10"
                      >
                        <LogOut className="h-4 w-4" />
                        {t("Вийти з акаунту", "Log out")}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileNavOpen((p) => !p)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-slate-300 lg:hidden"
              aria-label="Меню навігації"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="border-t border-white/10 bg-black/95 px-4 py-4 lg:hidden">
            <nav className="flex flex-col gap-1.5">
              <Link
                to="/catalog"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-elevated"
              >
                {t("Каталог (28 ігор)", "Catalog (28 games)")}
              </Link>
              {!user ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileNavOpen(false)}
                    className="btn-secondary text-sm"
                  >
                    {t("Увійти", "Log in")}
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileNavOpen(false)}
                    className="btn-primary text-sm"
                  >
                    {t("Реєстрація", "Sign up")}
                  </Link>
                </div>
              ) : (
                <>
                  <Link
                    to="/orders"
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-elevated"
                  >
                    {t("Покупки", "Purchases")}
                  </Link>
                  <Link
                    to="/sales"
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-amber-300 hover:bg-elevated"
                  >
                    {t("Продажі та мої пропозиції", "Sales & my offers")}
                  </Link>
                  <Link
                    to="/messages"
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-elevated"
                  >
                    {t("Повідомлення", "Messages")}
                  </Link>
                  <Link
                    to="/finances"
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-elevated"
                  >
                    {t("Фінанси", "Finances")}
                  </Link>
                </>
              )}
            </nav>
          </div>
        )}
      </header>

      <main
        key={`${lang}-${currency}-${fxInfo.uahPerUsd}-${fxInfo.uahPerEur}`}
        className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6"
      >
        <Outlet />
      </main>

      <footer className="relative z-10 mt-12 border-t border-white/[0.08] bg-black/95">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 text-xs text-slate-400 sm:px-6 md:grid-cols-4">
          <div className="space-y-3 md:col-span-1">
            <Link to="/" className="flex items-center gap-2.5 text-base font-bold text-white">
              <BrandKeycapLogo size="sm" />
              <span className="font-display">
                Game<span className="text-amber-400">Trade</span>
              </span>
            </Link>
            <p className="leading-relaxed text-slate-400">
              P2P біржа ігрових цінностей: акаунти, Valorant Points, скіни, золото та послуги з
              захистом кожної угоди між гравцями.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="font-semibold uppercase tracking-wider text-slate-200">Топові ігри</div>
            <div className="grid grid-cols-2 gap-1.5">
              <Link to="/catalog?game=counter-strike-2" className="hover:text-amber-300">
                Counter-Strike 2
              </Link>
              <Link to="/catalog?game=valorant" className="hover:text-amber-300">
                Valorant
              </Link>
              <Link to="/catalog?game=dota-2" className="hover:text-amber-300">
                Dota 2
              </Link>
              <Link to="/catalog?game=world-of-warcraft" className="hover:text-amber-300">
                World of Warcraft
              </Link>
              <Link to="/catalog?game=fortnite" className="hover:text-amber-300">
                Fortnite
              </Link>
              <Link to="/catalog?game=genshin-impact" className="hover:text-amber-300">
                Genshin Impact
              </Link>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="font-semibold uppercase tracking-wider text-slate-200">Маркетплейс</div>
            <div className="flex flex-col gap-1.5">
              <Link to="/catalog" className="hover:text-amber-300">
                Каталог пропозицій
              </Link>
              <Link to="/sell" className="hover:text-amber-300">
                Продати товар або акаунт
              </Link>
              <Link to="/privacy" className="hover:text-amber-300">
                Політика конфіденційності
              </Link>
              <Link to="/terms" className="hover:text-amber-300">
                Умови користування
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            <div className="font-semibold uppercase tracking-wider text-slate-200">
              Безпека та оплата
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/70 px-3 py-1 text-slate-300">
                <CreditCard className="h-3.5 w-3.5 text-amber-400" />
                Stripe / Visa / MC
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/70 px-3 py-1 text-slate-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Escrow Гарантія
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/70 px-3 py-1 text-slate-300">
                <Lock className="h-3.5 w-3.5 text-cyan-400" />
                Автовидача
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/70 px-3 py-1 text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Live Чат 24/7
              </span>
            </div>
            <p className="text-[11px] text-slate-500">© 2026 GameTrade. Усі права захищено.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
