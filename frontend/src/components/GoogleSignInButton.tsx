import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { useAuth } from "../lib/AuthContext";

interface GoogleAccountsId {
  initialize: (opts: {
    client_id: string;
    callback: (resp: { credential?: string }) => void;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    opts: {
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      shape?: "rectangular" | "pill" | "circle" | "square";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      width?: number;
      locale?: string;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

export function GoogleSignInButton({
  onError,
}: {
  onError?: (message: string | null) => void;
}) {
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const { data: authConfig } = useQuery({
    queryKey: ["auth-config"],
    queryFn: () => apiFetch<{ google_client_id: string | null }>("/auth/config"),
    staleTime: 10 * 60_000,
  });

  const clientId = authConfig?.google_client_id || "";

  useEffect(() => {
    if (!clientId || !containerRef.current) return;

    let cancelled = false;

    const mountButton = () => {
      const gid = window.google?.accounts?.id;
      if (!gid || !containerRef.current || cancelled) return;
      containerRef.current.innerHTML = "";
      gid.initialize({
        client_id: clientId,
        callback: async (resp) => {
          if (!resp.credential) return;
          onError?.(null);
          setPending(true);
          try {
            const u = await loginWithGoogle(resp.credential);
            if (u.role === "administrator") navigate("/admin");
            else navigate("/catalog");
          } catch (err) {
            onError?.(
              err instanceof Error ? err.message : "Не вдалося виконати вхід через Google"
            );
          } finally {
            setPending(false);
          }
        },
      });
      gid.renderButton(containerRef.current, {
        theme: "filled_black",
        size: "large",
        shape: "pill",
        text: "continue_with",
        width: 340,
        locale: "uk",
      });
    };

    if (window.google?.accounts?.id) {
      mountButton();
      return () => {
        cancelled = true;
      };
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    const script = existing || document.createElement("script");
    if (!existing) {
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", mountButton);
    return () => {
      cancelled = true;
      script.removeEventListener("load", mountButton);
    };
  }, [clientId, loginWithGoogle, navigate, onError]);

  if (clientId) {
    return (
      <div className="space-y-2">
        <div
          ref={containerRef}
          className="flex min-h-[42px] items-center justify-center overflow-hidden rounded-full"
        />
        {pending && (
          <p className="text-center text-xs text-slate-400">Авторизація через Google...</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() =>
          setFallbackNotice(
            "Для запуску Google-входу додайте GOOGLE_CLIENT_ID у Environment Variables на Vercel."
          )
        }
        className="gt-pill-btn flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 px-4 text-sm font-semibold"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62Z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
          />
        </svg>
        Продовжити з Google
      </button>
      {fallbackNotice && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-center text-[11px] leading-relaxed text-amber-200">
          {fallbackNotice}
        </div>
      )}
    </div>
  );
}
