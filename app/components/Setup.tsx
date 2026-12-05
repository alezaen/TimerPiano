"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore, BLOCK_OPTIONS, MAX_AREA_MINUTES, STEP_MINUTES } from "@/lib/store";
import { useAreas } from "@/lib/useAreas";
import { useT } from "@/lib/useT";
import type { AreaId } from "@/lib/types";
import { buildBlocks } from "@/lib/interleave";
import { requestAudioPermission, playStart, playStep, playTap, playShuffle } from "@/lib/audio";
import { vibrate } from "@/lib/haptics";
import { REPERTORIO_URL } from "@/lib/links";
import { areaDescuidada, historyOf, streak } from "@/lib/stats";
import { tinta } from "@/lib/areas";
import { pendientes } from "@/lib/sync";
import Progress from "./Progress";
import Meta from "./Meta";
import Heatmap from "./Heatmap";
import SyncSheet from "./SyncSheet";
import AreaSheet from "./AreaSheet";

/** Botón táctil: un toque suma una vez; mantenerlo apretado repite rápido. */
function HoldButton({
  onStep,
  atLimit,
  label,
  className,
  children,
}: {
  onStep: () => void;
  atLimit: boolean;
  label: string;
  className: string;
  children: React.ReactNode;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rep = useRef<ReturnType<typeof setInterval> | null>(null);
  const held = useRef(false);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    if (rep.current) clearInterval(rep.current);
    timer.current = null;
    rep.current = null;
  };
  useEffect(() => clear, []);

  return (
    <button
      aria-label={label}
      aria-disabled={atLimit}
      className={`${className} select-none transition-transform active:scale-90 ${atLimit ? "opacity-30" : ""}`}
      onPointerDown={() => {
        held.current = false;
        clear();
        timer.current = setTimeout(() => {
          held.current = true;
          onStep();
          rep.current = setInterval(onStep, 140);
        }, 420);
      }}
      onPointerUp={() => {
        const wasHeld = held.current;
        clear();
        held.current = false;
        if (!wasHeld) onStep();
      }}
      onPointerCancel={() => {
        clear();
        held.current = false;
      }}
      onPointerLeave={() => {
        clear();
        held.current = false;
      }}
      onClick={(e) => {
        if (e.detail === 0) onStep();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** Número que se puede tocar y escribir directo (ej. 25). */
function MinutesField({ value, label, onCommit }: { value: number; label: string; onCommit: (n: number) => void }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = parseInt(draft, 10);
    if (!Number.isNaN(n)) onCommit(n);
    setDraft(null);
  };
  return (
    <div className="relative w-[4.1rem] shrink-0">
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={t("minutosDe", { name: label })}
        value={draft ?? String(value)}
        onFocus={(e) => {
          const el = e.currentTarget;
          setDraft(String(value));
          requestAnimationFrame(() => el.select());
        }}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 3))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="num h-11 w-full pozo rounded-xl border border-transparent pr-6 text-center text-lg font-semibold outline-none focus:border-gold"
      />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-dim">{t("min")}</span>
    </div>
  );
}

export default function Setup() {
  const { minutes, blockMin, sound, lang, theme, sessions, auth, syncState, setMinutes, setBlockMin, toggleSound, setTheme, start } = useStore();
  const t = useT();
  const [seed, setSeed] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [editando, setEditando] = useState<AreaId | null>(null);
  const { areas: AREAS, byId: AREA_BY_ID } = useAreas();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const history = useMemo(() => historyOf(sessions), [sessions]);
  const pend = pendientes(sessions).length;
  const dot = !auth ? null : syncState === "error" ? "#ff6b5b" : syncState === "syncing" || pend > 0 ? "#d4b26e" : "#4ade80";

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const blocks = useMemo(() => buildBlocks(minutes, blockMin), [minutes, blockMin, seed]);
  const total = AREAS.reduce((t, a) => t + minutes[a.id], 0);
  const run = streak(history);
  const sugerida = useMemo(() => areaDescuidada(history), [history]);
  const aSug = sugerida ? AREA_BY_ID[sugerida] : null;

  const change = (id: AreaId, delta: number) => {
    const st = useStore.getState();
    const cur = st.minutes[id];
    const next = Math.max(0, Math.min(MAX_AREA_MINUTES, cur + delta));
    if (next === cur) return;
    setMinutes(id, next);
    vibrate(8);
    if (st.sound) playStep(next / STEP_MINUTES);
  };

  const go = () => {
    if (blocks.length === 0) return;
    requestAudioPermission();
    if (sound) playStart();
    vibrate([30, 40, 30]);
    start(blocks);
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-44 pt-[max(env(safe-area-inset-top),20px)]">
      <header className="flex items-center justify-between">
        <h1 className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">TimerPiano</h1>
        <div className="flex items-center gap-1">
          <a
            href={REPERTORIO_URL}
            aria-label={t("abrirEarPiano")}
            className="flex h-10 w-10 items-center justify-center rounded-full text-dim transition-transform active:scale-90 active:bg-line"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          </a>
          <button
            onClick={() => setSheet(true)}
            aria-label={auth ? t("sincronizacion") : t("conectarSync")}
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-dim transition-transform active:scale-90 active:bg-line"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 1 0 5 15.3 3.5 3.5 0 0 0 6.5 19z" />
            </svg>
            {dot && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full ring-2 ring-ink" style={{ background: dot }} />}
          </button>
          <button
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-label={theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
            className="flex h-10 w-10 items-center justify-center rounded-full text-dim transition-transform active:scale-90 active:bg-line"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {theme === "light" ? (
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              ) : (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </>
              )}
            </svg>
          </button>
          <button
            onClick={toggleSound}
            aria-pressed={sound}
            aria-label={sound ? t("sonidoOn") : t("sonidoOff")}
            className="flex h-10 w-10 items-center justify-center rounded-full text-dim transition-transform active:scale-90 active:bg-line"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 5 6 9H3v6h3l5 4V5z" />
              {sound ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6m0-6-5 6" />}
            </svg>
          </button>
        </div>
      </header>

      <section className="mt-8 flex items-end justify-between">
        <div>
          <p className="text-sm text-dim">{t("hoyPracticas")}</p>
          <p className="num text-7xl font-semibold leading-none tracking-tight">
            {total}
            <span className="ml-2 text-2xl font-medium text-dim">{t("min")}</span>
          </p>
        </div>
        {run > 0 && (
          <span className="num mb-1 rounded-full border border-line bg-card px-3 py-1 text-xs text-dim">
            <span aria-hidden>🔥</span> {t("racha")} <span className="font-semibold text-fg">{run}</span>
          </span>
        )}
      </section>

      {aSug && sugerida && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-line bg-card p-3.5">
          <p className="min-w-0 flex-1 text-sm leading-snug">
            <span className="font-semibold" style={{ color: tinta(aSug.color) }}>
              {aSug.label}
            </span>{" "}
            <span className="text-dim">va muy por debajo del resto esta semana.</span>
          </p>
          <button onClick={() => change(sugerida, 10)} className="h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-gold active:bg-line">
            +10 min hoy
          </button>
        </div>
      )}

      <section className="mt-6 space-y-2.5" aria-label={t("minutosPorArea")}>
        {AREAS.map((a) => {
          const m = minutes[a.id];
          return (
            <div
              key={a.id}
              className="rounded-2xl border border-line bg-card p-3"
              style={{ opacity: m > 0 ? 1 : 0.6 }}
            >
              <div className="flex items-center gap-3">
                <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: a.color }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center">
                    <p className="truncate font-serif text-[0.95rem] font-semibold leading-tight">{a.label}</p>
                    <button
                      onClick={() => setEditando(a.id)}
                      aria-label={t("editar", { name: a.label })}
                      className="-my-2 flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-dim transition-transform active:scale-90 active:bg-line"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                      </svg>
                    </button>
                  </div>
                  <p className="num truncate text-xs text-dim">
                    {m > 0 && total > 0 ? `${Math.round((m / total) * 100)}% · ` : ""}
                    {a.hint}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <HoldButton
                    onStep={() => change(a.id, -STEP_MINUTES)}
                    atLimit={m <= 0}
                    label={t("menosMinutos", { name: a.label })}
                    className="tecla flex h-11 w-10 shrink-0 items-center justify-center rounded-xl bg-line/60 text-2xl font-medium text-fg"
                  >
                    −
                  </HoldButton>
                  <MinutesField
                    value={m}
                    label={a.label}
                    onCommit={(n) => {
                      setMinutes(a.id, n);
                      vibrate(8);
                    }}
                  />
                  <HoldButton
                    onStep={() => change(a.id, STEP_MINUTES)}
                    atLimit={m >= MAX_AREA_MINUTES}
                    label={t("masMinutos", { name: a.label })}
                    className="tecla flex h-11 w-10 shrink-0 items-center justify-center rounded-xl bg-line/60 text-2xl font-medium text-fg"
                  >
                    +
                  </HoldButton>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      <section className="mt-6">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-dim">{t("cambioDeArea")}</p>
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-line bg-card p-1.5" role="radiogroup">
          {BLOCK_OPTIONS.map((n) => (
            <button
              key={n}
              role="radio"
              aria-checked={blockMin === n}
              onClick={() => {
                vibrate(8);
                if (sound) playTap();
                setBlockMin(n);
              }}
              className={`num h-11 rounded-xl text-sm font-semibold transition-colors ${
                blockMin === n ? "glow-gold bg-gold text-ink" : "text-dim"
              }`}
            >
              {n} {t("min")}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-4">
        <div className="flex items-center justify-between">
          <p className="font-serif text-base font-semibold">{t("tuOrden")}</p>
          <button
            onClick={() => {
              vibrate([10, 30, 10, 30, 10]);
              if (sound) playShuffle();
              setSeed((s) => s + 1);
            }}
            disabled={blocks.length < 2}
            className="-my-2 rounded-lg px-3 py-3 text-xs font-semibold text-gold disabled:opacity-30"
          >
            {t("mezclar")}
          </button>
        </div>
        {blocks.length > 0 ? (
          <>
            <div key={seed} className="mt-3 flex h-3 gap-[3px]" aria-hidden>
              {blocks.map((b, i) => (
                <div
                  key={i}
                  className="tp-pop rounded-full"
                  style={{
                    flexGrow: b.seconds,
                    background: AREA_BY_ID[b.area].color,
                    animationDelay: `${Math.min(i, 30) * 22}ms`,
                  }}
                />
              ))}
            </div>
            <p className="mt-3 text-xs text-dim">
              {t(blocks.length === 1 ? "bloque1" : "bloques", { n: blocks.length })}
            </p>
          </>
        ) : (
          <p className="mt-3 text-xs text-dim">{t("sumaMinutos")}</p>
        )}
        <details className="mt-2 text-xs text-dim">
          <summary className="cursor-pointer py-1">¿Por qué mezclar?</summary>
          <p className="pb-1 leading-relaxed">{t("notaMezcla")}</p>
        </details>
      </section>

      <Meta />

      <Progress />

      <Heatmap />

      <a
        href={REPERTORIO_URL}
        className="mt-6 flex items-center justify-between rounded-2xl border border-line bg-card p-4 transition-transform active:scale-[0.98]"
      >
        <div>
          <p className="font-medium">EarPiano</p>
          <p className="mt-0.5 text-xs text-dim">{t("earPianoSub")}</p>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-dim" aria-hidden>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </a>

      {sheet && <SyncSheet onClose={() => setSheet(false)} />}
      {editando && <AreaSheet id={editando} onClose={() => setEditando(null)} />}

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ink/92">
        <div className="mx-auto max-w-md px-5 pb-[max(env(safe-area-inset-bottom),12px)] pt-3">
          <button
            onClick={go}
            disabled={blocks.length === 0}
            className="h-14 w-full rounded-2xl glow-gold bg-gold text-base font-semibold text-ink transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            {t("empezar", { n: total })}
          </button>
        </div>
      </div>
    </main>
  );
}
