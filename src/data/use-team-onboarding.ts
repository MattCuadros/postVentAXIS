"use client";

import { useEffect, useState } from "react";
import { listOnboardingProgressByUser, subscribeOnboardingProgress } from "@/data/capsules";
import type { UserOnboardingProgress } from "@/lib/capsules";

/** Respaldo por si Realtime no llega: se relee cada 30 segundos y al volver a la pestaña. */
const REFRESH_MS = 30_000;

export type TeamOnboardingState =
  | { status: "cargando" }
  | { status: "sin-datos" }
  | { status: "lista"; byUser: Map<string, UserOnboardingProgress> };

/**
 * Avance del Onboarding de cada persona, para la lista de Usuarios del Coordinador. Se actualiza en
 * vivo con Supabase Realtime (cuando alguien termina una cápsula) y, de respaldo, cada 30 segundos.
 * `enabled` false (otro perfil, pantalla de pruebas) no consulta nada.
 */
export function useTeamOnboarding(enabled: boolean): TeamOnboardingState {
  const [state, setState] = useState<TeamOnboardingState>({ status: "cargando" });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let inFlight = false;
    let pending = false;

    async function refresh() {
      if (inFlight) {
        pending = true;
        return;
      }
      inFlight = true;
      const byUser = await listOnboardingProgressByUser();
      inFlight = false;
      if (cancelled) return;
      setState((current) => (byUser ? { status: "lista", byUser } : current.status === "lista" ? current : { status: "sin-datos" }));
      if (pending) {
        pending = false;
        void refresh();
      }
    }

    void refresh();
    const unsubscribe = subscribeOnboardingProgress(() => void refresh());
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);

  return enabled ? state : { status: "sin-datos" };
}
