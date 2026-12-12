import { Link } from "react-router-dom";
import { ArrowRight, Compass, Home } from "lucide-react";
import { usePreferences } from "../lib/PreferencesContext";
import { AnimatedPage } from "../components/UiPrimitives";

export function NotFoundPage() {
  const { t } = usePreferences();

  return (
    <AnimatedPage className="flex min-h-[60vh] items-center justify-center py-10">
      <div className="card-gamer max-w-lg space-y-5 p-8 text-center sm:p-10">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/10 px-4 py-1 font-mono text-xs font-bold text-amber-300">
          404 · NOT FOUND
        </div>
        <h1 className="font-display text-3xl tracking-wide text-white sm:text-4xl">
          {t("Сторінку не знайдено", "Page not found")}
        </h1>
        <p className="text-sm leading-relaxed text-slate-400">
          {t(
            "Можливо, лот уже викупили, або адреса містить помилку. Поверніться на головну або відкрийте каталог із 28 ігор.",
            "This offer may have been sold or the URL is incorrect. Return home or browse our catalog."
          )}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to="/" className="btn-primary px-6 py-2.5">
            <Home className="h-4 w-4" />
            {t("На головну", "Home")}
          </Link>
          <Link to="/catalog" className="btn-secondary px-6 py-2.5">
            <Compass className="h-4 w-4 text-amber-400" />
            {t("Відкрити каталог", "Open catalog")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </AnimatedPage>
  );
}
