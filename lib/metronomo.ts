"use client";

import { audioNow, clickAt } from "./audio";

export const BPM_MIN = 30;
export const BPM_MAX = 240;

/**
 * Metrónomo 4/4 programado sobre el reloj de audio (no sobre setTimeout), así no se desfasa.
 * `getBpm` se lee en cada tiempo: cambiar el tempo con el metrónomo sonando se nota al siguiente clic.
 * Devuelve la función que lo detiene.
 */
export function iniciarMetronomo(getBpm: () => number): () => void {
  let tiempo = 0;
  let siguiente = audioNow() + 0.08;
  const id = setInterval(() => {
    while (siguiente < audioNow() + 0.15) {
      clickAt(siguiente, tiempo % 4 === 0);
      siguiente += 60 / Math.max(BPM_MIN, Math.min(BPM_MAX, getBpm()));
      tiempo++;
    }
  }, 25);
  return () => clearInterval(id);
}
