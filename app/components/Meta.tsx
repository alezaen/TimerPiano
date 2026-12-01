"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { historyOf, secondsThisWeek } from "@/lib/stats";
import { vibrate } from "@/lib/haptics";

const PASO = 30;

/** Meta de la semana (lunes a domingo): minutos hechos frente a la meta, con una barra que avanza. */
export default function Meta() {
  const sessions = useStore((s) => s.sessions);
  const meta = useStore((s) => s.metaSemana);
  const setMeta = useStore((s) => s.setMetaSemana);
  const hecho = useMemo(() => Math.floor(secondsThisWeek(historyOf(sessions)) / 60), [sessions]);
  const pct = Math.min(100, Math.round((hecho / meta) * 100));
  const lista = hecho >= meta;

  return (
    <section className="mt-6 rounded-2xl border border-line bg-card p-4" aria-label="Meta de la semana">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-dim">Meta de la semana</p>
          <p className="num mt-1.5 text-2xl font-semibold leading-none">
            {hecho}
            <span className="text-base font-medium text-dim"> / {meta} min</span>
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              vibrate(8);
              setMeta(meta - PASO);
            }}
            aria-label="Bajar la meta 30 minutos"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card text-lg text-fg active:bg-line"
          >
            −
          </button>
          <button
            onClick={() => {
              vibrate(8);
              setMeta(meta + PASO);
            }}
            aria-label="Subir la meta 30 minutos"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card text-lg text-fg active:bg-line"
          >
            +
          </button>
        </div>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={meta}
        aria-valuenow={Math.min(hecho, meta)}
      >
        <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%`, transition: "width 0.4s ease-out" }} />
      </div>
      <p className="mt-2 text-xs text-dim">{lista ? "¡Meta cumplida! Todo lo extra suma." : `Te faltan ${meta - hecho} min. La semana empieza el lunes.`}</p>
    </section>
  );
}
