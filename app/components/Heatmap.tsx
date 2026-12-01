"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { sumSeconds } from "@/lib/areas";
import { historyOf, mapaDias } from "@/lib/stats";

const SEMANAS = 13;
const OPACIDAD = [0, 30, 50, 75, 100];
/** 0 = nada, 1 = menos de 10 min, 2 = menos de 25, 3 = menos de 45, 4 = 45 o más. */
const nivel = (seg: number) => {
  const m = seg / 60;
  return m < 1 ? 0 : m < 10 ? 1 : m < 25 ? 2 : m < 45 ? 3 : 4;
};
const fondo = (n: number) => (n === 0 ? "var(--color-line)" : `color-mix(in srgb, var(--color-gold) ${OPACIDAD[n]}%, transparent)`);

/** Mapa de calor de los últimos 3 meses: un cuadro por día, más fuerte mientras más practicaste. */
export default function Heatmap() {
  const sessions = useStore((s) => s.sessions);
  const history = useMemo(() => historyOf(sessions), [sessions]);
  if (sessions.length === 0) return null;
  const dias = mapaDias(SEMANAS);
  const practicados = dias.filter((d) => !d.future && sumSeconds(history[d.key]) >= 60).length;

  return (
    <section className="mt-6 rounded-2xl border border-line bg-card p-4" aria-label="Mapa de días practicados">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-dim">Tus últimos 3 meses</h2>
        <span className="num text-xs text-dim">{practicados} días</span>
      </div>
      <div
        className="mt-3 grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${SEMANAS}, minmax(0, 1fr))`, gridTemplateRows: "repeat(7, auto)", gridAutoFlow: "column" }}
        aria-hidden
      >
        {dias.map((d) => {
          const seg = sumSeconds(history[d.key]);
          return (
            <div
              key={d.key}
              title={d.future ? undefined : `${d.key}: ${Math.round(seg / 60)} min`}
              className="aspect-square rounded-[4px]"
              style={{ background: d.future ? "transparent" : fondo(nivel(seg)), opacity: d.future ? 0 : 1 }}
            />
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-dim" aria-hidden>
        menos
        {[0, 1, 2, 3, 4].map((n) => (
          <span key={n} className="h-2.5 w-2.5 rounded-[3px]" style={{ background: fondo(n) }} />
        ))}
        más
      </div>
    </section>
  );
}
