import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Gamepad2 } from "lucide-react";
import { cn } from "@/lib/utils";

const AUTH_STAGE_STYLES = `
.gt-auth-stage {
  --lx: 0;
  --ly: 0;
  position: relative;
  min-height: 100vh;
  width: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  background: #000000;
  color: #e7e9ea;
  -webkit-font-smoothing: antialiased;
}

.gt-auth-stage .gt-floor {
  position: fixed;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    ellipse 38% 58% at calc(50% + var(--lx) * 7%) 46%,
    #35373c 0%,
    #1d1e22 36%,
    #0b0b0d 64%,
    #000000 86%
  );
  animation: gtFade 1.2s ease-out both;
}

.gt-auth-stage .gt-beam {
  position: fixed;
  left: 50%;
  top: -210px;
  width: 680px;
  height: 580px;
  margin-left: -340px;
  pointer-events: none;
  transform-origin: 50% 100%;
  transform: rotate(calc(var(--lx) * 12deg));
  filter: blur(28px);
  mix-blend-mode: screen;
  animation: gtFade 1.6s 0.1s ease-out both;
}

.gt-auth-stage .gt-beam i {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    rgba(255, 255, 255, 0.22),
    rgba(251, 191, 36, 0.1) 55%,
    rgba(255, 255, 255, 0)
  );
  clip-path: polygon(42% 0, 58% 0, 100% 100%, 0 100%);
}

.gt-auth-stage .gt-dust {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.gt-auth-stage .gt-shadow {
  position: fixed;
  left: 50%;
  top: 295px;
  width: 500px;
  height: 760px;
  margin-left: -250px;
  pointer-events: none;
  transform-origin: 50% 0;
  transform: skewX(calc(var(--lx) * -7deg));
  filter: blur(16px);
  animation: gtFade 0.8s 0.25s ease-out both;
}

.gt-auth-stage .gt-shadow i {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    rgba(0, 0, 0, 0.97),
    rgba(0, 0, 0, 0.92) 55%,
    rgba(0, 0, 0, 0.72)
  );
  clip-path: polygon(19% 0, 81% 0, 100% 100%, 0 100%);
}

.gt-auth-stage .gt-key-wrap {
  position: relative;
  width: 224px;
  height: 224px;
  margin: 0 auto;
  animation: gtLand 0.9s 0s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

@media (min-width: 640px) {
  .gt-auth-stage .gt-key-wrap {
    width: 248px;
    height: 248px;
  }
}

.gt-auth-stage .gt-rings {
  position: absolute;
  left: 50%;
  top: 100%;
  width: 0;
  height: 0;
  pointer-events: none;
}

.gt-auth-stage .gt-rings i {
  position: absolute;
  left: -145px;
  top: -22px;
  width: 290px;
  height: 48px;
  border-radius: 50%;
  border: 0.7px solid rgba(251, 191, 36, 0.32);
  opacity: 0;
  animation: gtRing 6s cubic-bezier(0.15, 0.6, 0.3, 1) infinite;
}

.gt-auth-stage .gt-rings i:nth-child(2) {
  animation-delay: 2s;
}

.gt-auth-stage .gt-rings i:nth-child(3) {
  animation-delay: 4s;
}

.gt-auth-stage .gt-key {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 58px;
  transform: perspective(900px) rotateY(calc(var(--lx) * 12deg)) rotateX(calc(var(--ly) * -9deg));
  background: linear-gradient(180deg, #2b2c30 0%, #131417 44%, #060607 100%);
  box-shadow:
    inset 0 1.5px 0 rgba(255, 255, 255, 0.62),
    inset 0 0 0 1px rgba(255, 255, 255, 0.08),
    inset 0 -12px 26px rgba(0, 0, 0, 0.78),
    0 34px 64px -22px rgba(0, 0, 0, 0.96);
  display: grid;
  place-items: center;
}

.gt-auth-stage .gt-sheen {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  mix-blend-mode: screen;
  background: linear-gradient(
    115deg,
    transparent 36%,
    rgba(255, 255, 255, 0.18) 48%,
    rgba(251, 191, 36, 0.08) 56%,
    transparent 64%
  );
  background-size: 260% 100%;
  background-position: calc(50% - var(--lx) * 60%) 0;
}

.gt-auth-stage .gt-key svg {
  width: 124px;
  height: 124px;
  overflow: visible;
}

.gt-auth-stage .gt-trace {
  fill: none;
  stroke: #fbbf24;
  stroke-width: 5.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 52 948;
  animation: gtTrace 5.2s linear infinite;
  filter: drop-shadow(0 0 8px rgba(245, 158, 11, 0.95));
}

.gt-auth-stage .gt-live {
  position: absolute;
  top: 26px;
  right: 28px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #fbbf24;
  box-shadow: 0 0 12px 2px rgba(245, 158, 11, 0.9);
}

.gt-auth-stage .gt-live::after {
  content: "";
  position: absolute;
  inset: -5px;
  border-radius: 50%;
  border: 1px solid rgba(251, 191, 36, 0.75);
  animation: gtPing 2s ease-out infinite;
}

.gt-auth-stage .gt-title {
  margin: 0;
  font-size: 38px;
  line-height: 1.08;
  letter-spacing: -0.9px;
  font-weight: 800;
  color: #ffffff;
}

@media (min-width: 640px) {
  .gt-auth-stage .gt-title {
    font-size: 44px;
  }
}

.gt-auth-stage .gt-char {
  display: inline-block;
  animation: gtChar 0.65s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.gt-auth-stage .gt-rise {
  animation: gtRise 0.75s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.gt-auth-stage .gt-pill-btn {
  position: relative;
  overflow: hidden;
  border-radius: 9999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(12, 14, 18, 0.65);
  color: #e7e9ea;
  transition: border-color 0.25s, background 0.25s;
}

.gt-auth-stage .gt-pill-btn:hover {
  border-color: rgba(245, 158, 11, 0.55);
  background: rgba(255, 255, 255, 0.07);
}

.gt-auth-stage .gt-pill-btn::after,
.gt-auth-stage .gt-cont::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: -60%;
  width: 40%;
  transform: skewX(-20deg);
  pointer-events: none;
  background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.22), transparent);
}

.gt-auth-stage .gt-pill-btn::after {
  transition: left 0.7s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.gt-auth-stage .gt-pill-btn:hover::after {
  left: 130%;
}

.gt-auth-stage .gt-field {
  width: 100%;
  height: 48px;
  border: 1px solid #333639;
  border-radius: 12px;
  background: rgba(7, 9, 13, 0.78);
  color: #f8fafc;
  font-size: 14px;
  transition: border-color 0.25s, background 0.25s;
}

.gt-auth-stage .gt-field::placeholder {
  color: #71767b;
}

.gt-auth-stage .gt-field:hover {
  border-color: #536471;
}

.gt-auth-stage .gt-field:focus {
  border-color: #f59e0b;
  background: rgba(5, 7, 11, 0.95);
}

.gt-auth-stage .gt-cont {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 46px;
  border: 0;
  border-radius: 9999px;
  background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 55%, #f97316 100%);
  color: #090d16;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 10px 30px -8px rgba(245, 158, 11, 0.55);
  transition: filter 0.2s, transform 0.15s;
}

.gt-auth-stage .gt-cont:hover:not(:disabled) {
  filter: brightness(1.08);
}

.gt-auth-stage .gt-cont:active:not(:disabled) {
  transform: scale(0.985);
}

.gt-auth-stage .gt-cont:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gt-auth-stage .gt-cont::after {
  background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.85), transparent);
  mix-blend-mode: soft-light;
  animation: gtShine 4s 1.6s ease-in-out infinite;
}

.gt-auth-stage .gt-vig {
  position: fixed;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 75% 80% at 50% 45%, transparent 55%, rgba(0, 0, 0, 0.78) 100%);
}

.gt-auth-stage .gt-grain {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  opacity: 0.06;
  mix-blend-mode: overlay;
}

@keyframes gtFade {
  from { opacity: 0; }
}
@keyframes gtLand {
  from {
    opacity: 0;
    transform: translateY(-40px) scale(0.94);
    filter: blur(12px);
  }
}
@keyframes gtChar {
  from {
    opacity: 0;
    transform: translateY(14px);
    filter: blur(8px);
  }
}
@keyframes gtRise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}
@keyframes gtTrace {
  to { stroke-dashoffset: -1000; }
}
@keyframes gtPing {
  0% { transform: scale(0.6); opacity: 1; }
  100% { transform: scale(2.6); opacity: 0; }
}
@keyframes gtRing {
  0% { transform: scale(1); opacity: 0; }
  8% { opacity: 0.9; }
  100% { transform: scale(4.8); opacity: 0; }
}
@keyframes gtShine {
  0%, 55% { left: -60%; }
  100% { left: 130%; }
}

@media (prefers-reduced-motion: reduce) {
  .gt-auth-stage *,
  .gt-auth-stage *::before,
  .gt-auth-stage *::after {
    animation: none !important;
    transition: none !important;
  }
}
`;

const GAMETRADE_EMBLEM_PATH =
  "M58 58 H182 C202 58 216 74 220 96 L228 148 C231 169 216 186 196 186 C183 186 172 178 164 166 L152 148 H88 L76 166 C68 178 57 186 44 186 C24 186 9 169 12 148 L20 96 C24 74 38 58 58 58 Z M126 84 L96 122 H118 L112 152 L144 114 H122 L126 84 Z";

export function GameTradeAuthStage({
  mode,
  title,
  subtitle,
  children,
  className,
}: {
  mode: "login" | "register";
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dustRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const stageEl = stageRef.current;
    const canvas = dustRef.current;
    if (!stageEl || !canvas) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (reduceMotion) return;
      targetX = ((e.clientX / window.innerWidth) - 0.5) * 2;
      targetY = ((e.clientY / window.innerHeight) - 0.5) * 2;
    };

    const ctx = canvas.getContext("2d");
    const particles = Array.from({ length: 18 }, () => ({
      x: (Math.random() - 0.5) * 230,
      y: Math.random() * 260,
      r: 0.5 + Math.random() * 1.0,
      vy: -(0.12 + Math.random() * 0.2),
      vx: (Math.random() - 0.5) * 0.12,
      a: 0.14 + Math.random() * 0.3,
    }));

    const resize = () => {
      canvas.width = Math.max(320, Math.floor(window.innerWidth * 0.5));
      canvas.height = Math.max(240, Math.floor(window.innerHeight * 0.5));
    };
    resize();

    const tick = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      if (Math.abs(dx) > 0.0005 || Math.abs(dy) > 0.0005) {
        currentX += dx * 0.08;
        currentY += dy * 0.08;
        stageEl.style.setProperty("--lx", currentX.toFixed(4));
        stageEl.style.setProperty("--ly", currentY.toFixed(4));
      }

      if (ctx && !reduceMotion) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const cx = canvas.width / 2 + currentX * 14;
        for (const pt of particles) {
          pt.y += pt.vy;
          pt.x += pt.vx;
          if (pt.y < -10) {
            pt.y = 260;
            pt.x = (Math.random() - 0.5) * 220;
          }
          ctx.fillStyle = `rgba(253, 230, 138, ${pt.a})`;
          ctx.beginPath();
          ctx.arc(cx + pt.x, pt.y, pt.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", resize);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const wordsAndChars = title.split("");

  return (
    <div ref={stageRef} className={cn("gt-auth-stage", className)}>
      <style dangerouslySetInnerHTML={{ __html: AUTH_STAGE_STYLES }} />

      <div className="gt-floor" aria-hidden="true" />
      <div className="gt-beam" aria-hidden="true">
        <i />
      </div>
      <canvas ref={dustRef} className="gt-dust" aria-hidden="true" />
      <div className="gt-shadow" aria-hidden="true">
        <i />
      </div>

      <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-4 pt-5 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-amber-400/55 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-amber-400" />
          <Gamepad2 className="h-4 w-4 text-amber-400" />
          <span>
            Game<span className="text-amber-400">Trade</span>
          </span>
        </Link>

        <div className="inline-flex items-center rounded-full border border-white/15 bg-black/55 p-1 backdrop-blur-md">
          <Link
            to="/login"
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-semibold transition",
              mode === "login"
                ? "bg-amber-500 text-slate-950 shadow"
                : "text-slate-300 hover:text-white"
            )}
          >
            Вхід
          </Link>
          <Link
            to="/register"
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-semibold transition",
              mode === "register"
                ? "bg-amber-500 text-slate-950 shadow"
                : "text-slate-300 hover:text-white"
            )}
          >
            Реєстрація
          </Link>
        </div>
      </header>

      <main className="relative z-20 mx-auto flex max-w-md flex-col items-center px-4 pb-16 pt-4 sm:pt-6">

        <div className="gt-key-wrap">
          <div className="gt-rings" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="gt-key">
            <svg viewBox="0 0 240 240" aria-label="GameTrade">
              <defs>
                <linearGradient
                  id="gtFaceGrad"
                  x1={0}
                  y1={40}
                  x2={0}
                  y2={200}
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#ffffff" />
                  <stop offset={0.55} stopColor="#fde68a" />
                  <stop offset={1} stopColor="#94a3b8" />
                </linearGradient>
                <path id="gtEmblem" pathLength={1000} d={GAMETRADE_EMBLEM_PATH} />
              </defs>
              <use href="#gtEmblem" fill="url(#gtFaceGrad)" fillRule="evenodd" />
              <use href="#gtEmblem" className="gt-trace" />
            </svg>
            <span className="gt-live" aria-hidden="true" />
            <span className="gt-sheen" aria-hidden="true" />
          </div>
        </div>

        <div className="mt-7 text-center">
          <h1 className="gt-title">
            {wordsAndChars.map((ch, idx) => (
              <span
                key={`${ch}-${idx}`}
                className="gt-char"
                style={{ animationDelay: `${0.32 + idx * 0.035}s` }}
              >
                {ch === " " ? "\u00A0" : ch}
              </span>
            ))}
          </h1>
          {subtitle && (
            <p
              className="gt-rise mt-2 text-sm text-slate-400"
              style={{ animationDelay: "0.7s" }}
            >
              {subtitle}
            </p>
          )}
        </div>

        <div className="mt-6 w-full">{children}</div>
      </main>

      <div className="gt-vig" aria-hidden="true" />
    </div>
  );
}

export const Component = GameTradeAuthStage;
