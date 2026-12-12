import { FileCheck2, ShieldAlert } from "lucide-react";
import { AnimatedPage } from "../components/UiPrimitives";

export function PrivacyPolicyPage() {
  return (
    <AnimatedPage className="mx-auto max-w-3xl space-y-6 py-2">
      <div className="card-panel space-y-5 p-6 sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
          <FileCheck2 className="h-3.5 w-3.5" />
          GDPR та криптографія
        </div>
        <h1 className="text-2xl font-bold text-white">Політика конфіденційності GameTrade</h1>
        <p className="text-sm leading-relaxed text-slate-300">
          Вебплатформа <strong className="text-white">GameTrade</strong> створена в межах навчальної
          курсової роботи та працює виключно з тестовими обліковими даними.
        </p>

        <h2 className="pt-2 text-lg font-semibold text-white">1. Які дані зберігаються</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
          <li>Облікові дані профілю: email, нікнейм та криптографічний хеш пароля (Argon2id).</li>
          <li>Історія замовлень, незмінні знімки конфігурації та переписка в межах замовлення.</li>
          <li>
            Тестові ігрові облікові дані шифруються через Fernet (AES-128-CBC + HMAC-SHA256) та
            автоматично стираються з бази даних одразу після завершення, скасування або повернення
            коштів.
          </li>
          <li>
            Платіжні реквізити банківських карток не передаються і не зберігаються на серверах
            GameTrade.
          </li>
        </ul>

        <h2 className="pt-2 text-lg font-semibold text-white">2. Права користувача</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          У розділі «Профіль та дані» кожен авторизований користувач може завантажити архів власних
          персональних даних у форматі JSON або виконати анонімізацію свого облікового запису.
        </p>
      </div>
    </AnimatedPage>
  );
}

export function TermsPage() {
  return (
    <AnimatedPage className="mx-auto max-w-3xl space-y-6 py-2">
      <div className="card-panel space-y-5 p-6 sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
          <ShieldAlert className="h-3.5 w-3.5" />
          Правила платформи
        </div>
        <h1 className="text-2xl font-bold text-white">Умови використання та обмеження</h1>
        <p className="text-sm leading-relaxed text-slate-300">
          Інформаційна система <strong className="text-white">GameTrade</strong> є навчальною
          програмною реалізацією для демонстрації архітектури веб-API, серверного ціноутворення та
          захищеного платіжного контуру.
        </p>

        <h2 className="pt-2 text-lg font-semibold text-white">
          1. Навчальний характер та sandbox-платежі
        </h2>
        <p className="text-sm leading-relaxed text-slate-300">
          Усі фінансові операції виконуються виключно в тестовому режимі (Stripe Sandbox або ручний
          рахунок). Реальні кошти не списуються.
        </p>

        <h2 className="pt-2 text-lg font-semibold text-white">2. Обмеження предметної області</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          Передавання облікових записів третім особам може суперечити ліцензійним угодам (EULA /
          Terms of Service) відповідних видавців відеоігор. У системі заборонено вводити справжні
          облікові дані реальних акаунтів.
        </p>

        <h2 className="pt-2 text-lg font-semibold text-white">3. Політика скасування та повернень</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          До моменту підтвердженої оплати клієнт може самостійно скасувати замовлення; несплачені
          замовлення також автоматично скасовуються через 30 хвилин. Після оплати повернення коштів
          (повне або часткове) виконується адміністратором.
        </p>
      </div>
    </AnimatedPage>
  );
}
