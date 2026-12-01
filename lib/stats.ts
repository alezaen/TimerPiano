import type { AreaId, Block, SessionRecord, Seconds } from "./types";
import { AREA_IDS, emptySeconds, sumSeconds } from "./areas";

export const dayKey = (d: Date = new Date()): string => {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};

/** Un día cuenta para la racha si practicaste al menos 1 minuto. */
const MIN_SECONDS = 60;

/**
 * Racha con perdón: un solo día sin practicar NO la rompe (hacen falta dos seguidos para cortarla).
 * Cuenta solo los días practicados. Si hoy aún no practicaste, no cuenta como fallo.
 */
export function streak(history: Record<string, Seconds>): number {
  const d = new Date();
  if (sumSeconds(history[dayKey(d)]) < MIN_SECONDS) d.setDate(d.getDate() - 1);
  let n = 0;
  let fallos = 0;
  while (fallos < 2) {
    if (sumSeconds(history[dayKey(d)]) >= MIN_SECONDS) {
      n++;
      fallos = 0;
    } else {
      fallos++;
    }
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Últimos `n` días, el más antiguo primero; el último es hoy. */
export function lastDays(n: number, names: string[] = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"]): { key: string; label: string; isToday: boolean }[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (n - 1 - i));
    return { key: dayKey(d), label: names[d.getDay()], isToday: i === n - 1 };
  });
}

/** Suma las sesiones por día: { "2026-11-13": { solfeo: 300, ... } }. */
export function historyOf(sessions: SessionRecord[]): Record<string, Seconds> {
  const out: Record<string, Seconds> = {};
  for (const s of sessions) {
    const day = (out[s.f] ??= emptySeconds());
    for (const id of AREA_IDS) day[id] += s.d[id];
  }
  return out;
}

/** Segundos planeados por área según los bloques de la sesión. */
export function plannedBy(blocks: Block[]): Seconds {
  const out = emptySeconds();
  for (const b of blocks) out[b.area] += b.seconds;
  return out;
}

/** Segundos practicados en los últimos `n` días (hoy incluido). */
export function secondsInLastDays(history: Record<string, Seconds>, n: number): number {
  return lastDays(n).reduce((t, d) => t + sumSeconds(history[d.key]), 0);
}

/** El lunes (a las 00:00) de la semana de `d`. */
export function semanaDesdeLunes(d: Date = new Date()): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Segundos practicados en la semana de lunes a domingo que está en curso. */
export function secondsThisWeek(history: Record<string, Seconds>): number {
  const ini = semanaDesdeLunes();
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(ini);
    d.setDate(ini.getDate() + i);
    total += sumSeconds(history[dayKey(d)]);
  }
  return total;
}

/** Los días del mapa de calor: `semanas` semanas completas (lunes a domingo), la última es la actual. Los días que aún no llegan van con future = true. */
export function mapaDias(semanas = 13): { key: string; future: boolean }[] {
  const hoy = dayKey();
  const ini = semanaDesdeLunes();
  ini.setDate(ini.getDate() - 7 * (semanas - 1));
  return Array.from({ length: semanas * 7 }, (_, i) => {
    const d = new Date(ini);
    d.setDate(ini.getDate() + i);
    const key = dayKey(d);
    return { key, future: key > hoy };
  });
}

/** El área más descuidada de los últimos 7 días, o null si no hay datos suficientes (menos de 30 min) o ninguna destaca (menos de la mitad del promedio). */
export function areaDescuidada(history: Record<string, Seconds>): AreaId | null {
  const por = emptySeconds();
  for (const d of lastDays(7)) for (const id of AREA_IDS) por[id] += history[d.key]?.[id] ?? 0;
  const total = AREA_IDS.reduce((t, id) => t + por[id], 0);
  if (total < 30 * 60) return null;
  let peor = AREA_IDS[0];
  for (const id of AREA_IDS) if (por[id] < por[peor]) peor = id;
  return por[peor] < (total / AREA_IDS.length) * 0.5 ? peor : null;
}
