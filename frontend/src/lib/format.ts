export type AppCurrency = "UAH" | "USD" | "EUR";
export type AppLang = "uk" | "en";

export interface FxRateInfo {
  uahPerUsd: number;
  uahPerEur: number;
  source: string;
  updatedAt: string;
}

export const CURRENCY_META: Record<
  AppCurrency,
  { symbol: string; labelUk: string; labelEn: string; rateFromUsd: number }
> = {
  UAH: { symbol: "₴", labelUk: "Гривня (₴)", labelEn: "Hryvnia (₴)", rateFromUsd: 45.1 },
  USD: { symbol: "$", labelUk: "Долар ($)", labelEn: "Dollar ($)", rateFromUsd: 1.0 },
  EUR: { symbol: "€", labelUk: "Євро (€)", labelEn: "Euro (€)", rateFromUsd: 0.9167 },
};

const STORAGE_CURRENCY_KEY = "gt_currency";
const STORAGE_LANG_KEY = "gt_lang";
const STORAGE_FX_KEY = "gt_fx_cache";

let currentFxInfo: FxRateInfo = {
  uahPerUsd: 45.1,
  uahPerEur: 49.2,
  source: "default",
  updatedAt: "",
};

function restoreCachedFx(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_FX_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.UAH === "number" && parsed.UAH > 10 && typeof parsed?.EUR === "number") {
      CURRENCY_META.UAH.rateFromUsd = parsed.UAH;
      CURRENCY_META.EUR.rateFromUsd = parsed.EUR;
      currentFxInfo = {
        uahPerUsd: parsed.uahPerUsd || parsed.UAH,
        uahPerEur: parsed.uahPerEur || 49.2,
        source: parsed.source || "rulya-bank.com.ua",
        updatedAt: parsed.updatedAt || "",
      };
    }
  } catch {
  }
}

restoreCachedFx();

export function getFxInfo(): FxRateInfo {
  return currentFxInfo;
}

export function updateExchangeRates(payload: {
  UAH: number;
  EUR: number;
  uahPerUsd: number;
  uahPerEur: number;
  source: string;
  updatedAt: string;
}): FxRateInfo {
  if (payload.UAH > 10) CURRENCY_META.UAH.rateFromUsd = payload.UAH;
  if (payload.EUR > 0.1) CURRENCY_META.EUR.rateFromUsd = payload.EUR;
  currentFxInfo = {
    uahPerUsd: payload.uahPerUsd,
    uahPerEur: payload.uahPerEur,
    source: payload.source,
    updatedAt: payload.updatedAt,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        STORAGE_FX_KEY,
        JSON.stringify({
          UAH: CURRENCY_META.UAH.rateFromUsd,
          EUR: CURRENCY_META.EUR.rateFromUsd,
          ...currentFxInfo,
        })
      );
    } catch {
    }
  }
  return currentFxInfo;
}

function readInitialCurrency(): AppCurrency {
  if (typeof window === "undefined") return "UAH";
  const raw = window.localStorage.getItem(STORAGE_CURRENCY_KEY);
  if (raw === "UAH" || raw === "USD" || raw === "EUR") return raw;
  return "UAH";
}

function readInitialLang(): AppLang {
  if (typeof window === "undefined") return "uk";
  const raw = window.localStorage.getItem(STORAGE_LANG_KEY);
  if (raw === "uk" || raw === "en") return raw;
  return "uk";
}

let activeCurrency: AppCurrency = readInitialCurrency();
let activeLang: AppLang = readInitialLang();

export function getActiveCurrency(): AppCurrency {
  return activeCurrency;
}

export function setActiveCurrency(currency: AppCurrency): void {
  activeCurrency = currency;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_CURRENCY_KEY, currency);
  }
}

export function getActiveLang(): AppLang {
  return activeLang;
}

export function setActiveLang(lang: AppLang): void {
  activeLang = lang;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_LANG_KEY, lang);
  }
}

export function convertUsdCentsToInputValue(usdCents: number, currency: AppCurrency = activeCurrency): number {
  const rate = CURRENCY_META[currency].rateFromUsd;
  return Number(((usdCents / 100) * rate).toFixed(currency === "UAH" ? 0 : 2));
}

export function convertInputToUsdCents(amount: number, currency: AppCurrency = activeCurrency): number {
  const rate = CURRENCY_META[currency].rateFromUsd;
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.max(10, Math.round((amount / rate) * 100));
}

export function formatMoney(
  usdCents: number | null | undefined,
  currency: AppCurrency = activeCurrency
): string {
  if (usdCents === null || usdCents === undefined) return "—";
  const meta = CURRENCY_META[currency];
  const value = (usdCents / 100) * meta.rateFromUsd;
  if (currency === "UAH") {
    return `${Math.round(value).toLocaleString("uk-UA")} ₴`;
  }
  return `${meta.symbol}${value.toFixed(2)}`;
}

export function formatUsd(cents: number | null | undefined): string {
  return formatMoney(cents, activeCurrency);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(activeLang === "en" ? "en-GB" : "uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  awaiting_payment: {
    label: "Очікує оплати",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  paid: {
    label: "Оплачено",
    className: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  },
  assigned: {
    label: "Очікує видачі",
    className: "border-indigo-500/40 bg-indigo-500/10 text-indigo-300",
  },
  in_progress: {
    label: "У роботі",
    className: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
  },
  completed: {
    label: "Виконано",
    className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  cancelled: {
    label: "Скасовано",
    className: "border-slate-500/40 bg-slate-500/10 text-slate-300",
  },
  refunded: {
    label: "Кошти повернуто",
    className: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  },
};

export const PAYMENT_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  pending: {
    label: "Очікує оплати",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  pending_manual: {
    label: "Очікує підтвердження адміна",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  succeeded: {
    label: "Успішно",
    className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  failed: {
    label: "Відхилено",
    className: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  },
  expired: {
    label: "Прострочено",
    className: "border-slate-500/40 bg-slate-500/10 text-slate-300",
  },
  cancelled: {
    label: "Скасовано",
    className: "border-slate-500/40 bg-slate-500/10 text-slate-300",
  },
  amount_mismatch: {
    label: "Розбіжність суми",
    className: "border-rose-500/50 bg-rose-500/20 text-rose-200",
  },
  partially_refunded: {
    label: "Часткове повернення",
    className: "border-purple-500/40 bg-purple-500/10 text-purple-300",
  },
  refunded: {
    label: "Повернено",
    className: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  },
};

export const PRICING_MODEL_LABELS: Record<string, string> = {
  per_unit: "За одиницю",
  range: "Діапазон (від → до)",
  item_selection: "Вибір позицій",
  fixed_package: "Фіксований пакет",
  time_based: "Погодинно / за бої",
  hybrid: "Комбінована модель",
};

export const ROLE_LABELS: Record<string, string> = {
  guest: "Гість",
  customer: "Гравець",
  booster: "Гравець",
  administrator: "Адмін",
};
