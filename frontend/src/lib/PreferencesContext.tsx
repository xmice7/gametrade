import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "./api";
import {
  AppCurrency,
  AppLang,
  CURRENCY_META,
  formatMoney,
  FxRateInfo,
  getActiveCurrency,
  getActiveLang,
  getFxInfo,
  setActiveCurrency,
  setActiveLang,
  updateExchangeRates,
} from "./format";

interface FxApiResponse {
  uah_per_usd: number;
  uah_per_eur: number;
  rates: { USD: number; UAH: number; EUR: number };
  source: string;
  updated_at: string;
  refresh_interval_hours: number;
}

interface PreferencesContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  currency: AppCurrency;
  setCurrency: (currency: AppCurrency) => void;
  currencySymbol: string;
  fxInfo: FxRateInfo;
  formatPrice: (usdCents: number | null | undefined) => string;
  t: (ukText: string, enText: string) => string;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);
const FX_POLL_MS = 12 * 3600 * 1000;

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => getActiveLang());
  const [currency, setCurrencyState] = useState<AppCurrency>(() => getActiveCurrency());
  const [fxInfo, setFxInfo] = useState<FxRateInfo>(() => getFxInfo());

  useEffect(() => {
    let active = true;
    const syncRates = async () => {
      try {
        const res = await apiFetch<FxApiResponse>("/fx/rates", { skipAuthRefresh: true });
        if (!active || !res?.rates) return;
        const nextInfo = updateExchangeRates({
          UAH: res.rates.UAH,
          EUR: res.rates.EUR,
          uahPerUsd: res.uah_per_usd,
          uahPerEur: res.uah_per_eur,
          source: res.source,
          updatedAt: res.updated_at,
        });
        setFxInfo(nextInfo);
      } catch {
      }
    };

    syncRates();
    const timer = window.setInterval(syncRates, FX_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const setLang = useCallback((next: AppLang) => {
    setActiveLang(next);
    setLangState(next);
  }, []);

  const setCurrency = useCallback((next: AppCurrency) => {
    setActiveCurrency(next);
    setCurrencyState(next);
  }, []);

  const formatPrice = useCallback(
    (usdCents: number | null | undefined) => formatMoney(usdCents, currency),
    [currency, fxInfo.uahPerUsd, fxInfo.uahPerEur]
  );

  const t = useCallback(
    (ukText: string, enText: string) => (lang === "en" ? enText : ukText),
    [lang]
  );

  return (
    <PreferencesContext.Provider
      value={{
        lang,
        setLang,
        currency,
        setCurrency,
        currencySymbol: CURRENCY_META[currency].symbol,
        fxInfo,
        formatPrice,
        t,
      }}
    >
      <div className="contents">{children}</div>
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used within PreferencesProvider");
  return ctx;
}
