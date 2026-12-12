import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Lock, Mail, User } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import type { UserPublic } from "../lib/types";
import { GameTradeAuthStage } from "@/components/ui/x-modern-stunning-sign-in";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import { AnimatedPage, ErrorBanner } from "../components/UiPrimitives";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role === "administrator") navigate("/admin");
      else navigate("/catalog");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Помилка входу");
    } finally {
      setLoading(false);
    }
  };

  return (
    <GameTradeAuthStage
      mode="login"
      title="Вхід у гру."
      subtitle="Авторизуйся в GameTrade для замовлень, чату та трекінгу угод"
    >
      <div className="space-y-4">
        <div className="gt-rise" style={{ animationDelay: "0.78s" }}>
          <GoogleSignInButton onError={setErrorMsg} />
        </div>

        <div
          className="gt-rise flex items-center gap-3 text-xs font-medium text-slate-400"
          style={{ animationDelay: "0.86s" }}
        >
          <span className="h-px flex-1 bg-white/15" />
          <span>або через пошту чи нікнейм</span>
          <span className="h-px flex-1 bg-white/15" />
        </div>

        <form onSubmit={submit} className="space-y-3">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 backdrop-blur">
              {errorMsg}
            </div>
          )}

          <div
            className="gt-rise relative"
            style={{ animationDelay: "0.94s" }}
          >
            <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              aria-label="Email або нікнейм"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="gt-field pl-10 pr-4"
              placeholder="Email або нікнейм"
            />
          </div>

          <div
            className="gt-rise space-y-1.5"
            style={{ animationDelay: "1.02s" }}
          >
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                aria-label="Пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="gt-field pl-10 pr-4"
                placeholder="Пароль"
              />
            </div>
            <div className="flex justify-end">
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-amber-400 hover:underline"
              >
                Забули пароль?
              </Link>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="gt-cont gt-rise"
            style={{ animationDelay: "1.1s" }}
          >
            {loading ? "Перевірка..." : "Увійти"}
          </button>
        </form>

        <div
          className="gt-rise space-y-2.5 pt-1 text-center text-xs text-slate-400"
          style={{ animationDelay: "1.18s" }}
        >
          <p>
            Немає облікового запису?{" "}
            <Link to="/register" className="font-semibold text-amber-400 hover:underline">
              Зареєструватися
            </Link>
          </p>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Продовжуючи, ви приймаєте{" "}
            <Link to="/terms" className="text-slate-300 hover:text-amber-300">
              Умови використання
            </Link>{" "}
            та{" "}
            <Link to="/privacy" className="text-slate-300 hover:text-amber-300">
              Політику конфіденційності
            </Link>
            .
          </p>
        </div>
      </div>
    </GameTradeAuthStage>
  );
}

export function RegisterPage() {
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);

  const registerMutation = useMutation({
    mutationFn: () =>
      apiFetch<UserPublic>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, username, password }),
      }),
    onSuccess: () => setDone(true),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    registerMutation.mutate();
  };

  return (
    <GameTradeAuthStage
      mode="register"
      title="Почни гру."
      subtitle="Створи акаунт GameTrade за 15 секунд та відкрий доступ до каталогу"
    >
      {done ? (
        <div className="gt-rise space-y-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center backdrop-blur-md">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
          <div className="space-y-1 text-sm text-emerald-100">
            <div className="font-bold">Акаунт створено!</div>
            <p className="text-xs text-emerald-200/85">
              Посилання для підтвердження пошти надіслано на <strong>{email}</strong>.
            </p>
          </div>
          <Link to="/login" className="gt-cont flex items-center justify-center">
            Перейти до входу
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="gt-rise" style={{ animationDelay: "0.72s" }}>
            <GoogleSignInButton />
          </div>

          <div
            className="gt-rise flex items-center gap-3 text-xs font-medium text-slate-400"
            style={{ animationDelay: "0.76s" }}
          >
            <span className="h-px flex-1 bg-white/15" />
            <span>або створи акаунт</span>
            <span className="h-px flex-1 bg-white/15" />
          </div>

          <form onSubmit={submit} className="space-y-3">
            {registerMutation.error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 backdrop-blur">
                {registerMutation.error instanceof Error
                  ? registerMutation.error.message
                  : "Помилка реєстрації"}
              </div>
            )}

            <div className="gt-rise relative" style={{ animationDelay: "0.8s" }}>
              <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                aria-label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="gt-field pl-10 pr-4"
                placeholder="Email (наприклад you@gmail.com)"
              />
            </div>

            <div className="gt-rise relative" style={{ animationDelay: "0.88s" }}>
              <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                required
                minLength={3}
                aria-label="Нікнейм"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="gt-field pl-10 pr-4"
                placeholder="Нікнейм (мін. 3 символи)"
              />
            </div>

            <div className="gt-rise relative" style={{ animationDelay: "0.96s" }}>
              <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={8}
                aria-label="Пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="gt-field pl-10 pr-4"
                placeholder="Пароль (мін. 8 символів)"
              />
            </div>

            <button
              type="submit"
              disabled={registerMutation.isPending}
              className="gt-cont gt-rise"
              style={{ animationDelay: "1.04s" }}
            >
              {registerMutation.isPending ? "Створення акаунта..." : "Зареєструватися"}
            </button>
          </form>

          <div
            className="gt-rise space-y-2.5 pt-1 text-center text-xs text-slate-400"
            style={{ animationDelay: "1.12s" }}
          >
            <p>
              Вже маєте акаунт?{" "}
              <Link to="/login" className="font-semibold text-amber-400 hover:underline">
                Увійти
              </Link>
            </p>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Реєструючись, ви приймаєте{" "}
              <Link to="/terms" className="text-slate-300 hover:text-amber-300">
                Умови використання
              </Link>{" "}
              та{" "}
              <Link to="/privacy" className="text-slate-300 hover:text-amber-300">
                Політику конфіденційності
              </Link>
              .
            </p>
          </div>
        </div>
      )}
    </GameTradeAuthStage>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const verifyMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token }),
      }),
    onSuccess: (res) => setStatusMsg(res.message),
  });

  return (
    <AnimatedPage className="mx-auto max-w-md py-4">
      <div className="card-panel space-y-4 p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <Mail className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-white">Підтвердження електронної пошти</h1>
        {verifyMutation.error && (
          <ErrorBanner
            message={
              verifyMutation.error instanceof Error
                ? verifyMutation.error.message
                : "Недійсний токен"
            }
          />
        )}
        {statusMsg ? (
          <>
            <p className="text-sm text-emerald-300">{statusMsg}</p>
            <Link to="/login" className="btn-primary w-full">
              Увійти
            </Link>
          </>
        ) : (
          <button
            type="button"
            disabled={!token || verifyMutation.isPending}
            onClick={() => verifyMutation.mutate()}
            className="btn-primary w-full"
          >
            {verifyMutation.isPending ? "Перевірка..." : "Підтвердити email"}
          </button>
        )}
      </div>
    </AnimatedPage>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sentMsg, setSentMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    onSuccess: (res) => setSentMsg(res.message),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <AnimatedPage className="mx-auto max-w-md py-4">
      <div className="card-panel space-y-4 p-6 sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-bold text-white">Відновлення пароля</h1>
        <p className="text-sm text-slate-400">
          Вкажіть email, на який зареєстровано ваш обліковий запис
        </p>

        {sentMsg ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              {sentMsg}
            </div>
            <Link to="/login" className="btn-secondary w-full">
              Повернутися до входу
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {mutation.error && (
              <ErrorBanner
                message={mutation.error instanceof Error ? mutation.error.message : "Помилка"}
              />
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              placeholder="you@gmail.com"
            />
            <button type="submit" disabled={mutation.isPending} className="btn-primary w-full">
              {mutation.isPending ? "Надсилання..." : "Надіслати інструкцію"}
            </button>
          </form>
        )}
      </div>
    </AnimatedPage>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, new_password: newPassword }),
      }),
    onSuccess: (res) => setDoneMsg(res.message),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <AnimatedPage className="mx-auto max-w-md py-4">
      <div className="card-panel space-y-4 p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-white">Новий пароль</h1>
        {doneMsg ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-300">{doneMsg}</p>
            <Link to="/login" className="btn-primary w-full">
              Увійти з новим паролем
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {mutation.error && (
              <ErrorBanner
                message={mutation.error instanceof Error ? mutation.error.message : "Помилка"}
              />
            )}
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Токен відновлення"
              className="input-field font-mono text-xs"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Новий пароль (мін. 8 символів)"
              className="input-field"
            />
            <button type="submit" disabled={mutation.isPending} className="btn-primary w-full">
              Змінити пароль
            </button>
          </form>
        )}
      </div>
    </AnimatedPage>
  );
}
