"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { useWakeLock } from "@/lib/wakeLock";
import { leerPlan } from "@/lib/plan";
import type { AreaId } from "@/lib/types";
import Setup from "./components/Setup";
import Session from "./components/Session";

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const status = useStore((s) => s.session?.status);
  const hasSession = useStore((s) => s.session !== null);
  const theme = useStore((s) => s.theme);

  useEffect(() => {
    try {
      localStorage.removeItem("timerpiano-v1");
    } catch {}
    useStore.getState().recover();
    // Plan sugerido por EarPiano (#plan=solfeo-5,oido-5): pone esos minutos y deja que tú des a empezar.
    if (location.hash.startsWith("#plan=")) {
      const plan = leerPlan(location.hash);
      if (plan) for (const [id, min] of Object.entries(plan)) useStore.getState().setMinutes(id as AreaId, min);
      history.replaceState(null, "", location.pathname + location.search);
    }
    setMounted(true);
  }, []);

  // Tema claro u oscuro: se aplica en <html> y al color de la barra del navegador.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f4f1ff" : "#07051a");
  }, [theme]);

  // La app queda fija en español (el botón de idioma se quitó): si había otro idioma guardado, se vuelve a español.
  useEffect(() => {
    if (useStore.getState().lang !== "es") useStore.getState().setLang("es");
  }, []);

  useWakeLock(status === "running");

  // Sincroniza al abrir, al volver a la app y poco después de cada cambio (sesión terminada o ajustes).
  useEffect(() => {
    if (!mounted) return;
    const st = useStore;
    const hayQueSubir = () => {
      const s = st.getState();
      return Boolean(s.auth) && (s.sessions.some((x) => x.p) || s.ajustesTs > s.ajustesOk);
    };
    void st.getState().sync();

    let t: ReturnType<typeof setTimeout> | null = null;
    const unsub = st.subscribe((nuevo, previo) => {
      // Solo cuando cambian las sesiones o los ajustes (así un fallo de red no provoca reintentos sin fin).
      if (nuevo.sessions === previo.sessions && nuevo.ajustesTs === previo.ajustesTs) return;
      if (!hayQueSubir()) return;
      if (t) clearTimeout(t);
      t = setTimeout(() => void st.getState().sync(), 2500);
    });
    const onVisible = () => document.visibilityState === "visible" && void st.getState().sync();
    document.addEventListener("visibilitychange", onVisible);
    // Si practicaste sin internet, al volver la conexión se sube lo pendiente solo.
    const onOnline = () => void st.getState().sync();
    window.addEventListener("online", onOnline);
    return () => {
      unsub();
      if (t) clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [mounted]);

  if (!mounted) return <div className="min-h-dvh" />;
  return hasSession ? <Session /> : <Setup />;
}
