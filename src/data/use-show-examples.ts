"use client";

import { useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { SessionContext } from "@/data/session-context";
import { useDataContext } from "@/data/store-context";
import type { DataState } from "@/data/store";
import { showsExamples, withoutExamples } from "@/lib/example-data";
import { withoutDiscarded } from "@/lib/discarded-tickets";
import { seesUnapprovedProjects, withoutUnapprovedProjects } from "@/lib/project-approval";

const KEY = "postventaxis:mostrar-ejemplos";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Preferencia del Coordinador en este navegador: ver los datos de ejemplo (apagada por defecto). */
export function useCoordinatorExamples(): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((next: boolean) => {
    try {
      if (next) window.localStorage.setItem(KEY, "1");
      else window.localStorage.removeItem(KEY);
    } catch {
      // Sin almacenamiento: la preferencia no se conserva.
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [value, set];
}

/**
 * Datos que se muestran: sin los de ejemplo para cualquier sesión real, salvo que el Coordinador los
 * active, y sin las obras por validar para quien no es Coordinador ni Jefe PostVenta (también al
 * "Ver como"), ni los requerimientos eliminados por mal ingreso. Las escrituras siguen usando el estado completo (`useDataContext`).
 */
export function useVisibleState(): { state: DataState; examplesVisible: boolean } {
  const { state } = useDataContext();
  const session = useContext(SessionContext);
  const [wanted] = useCoordinatorExamples();
  const realUser = session?.realUser ?? null;
  const examplesVisible = showsExamples(realUser, state.remote, wanted);
  const hideUnapproved = session?.user != null && !seesUnapprovedProjects(session.user.role);
  const visible = useMemo(() => {
    const shown = withoutDiscarded(examplesVisible ? state : withoutExamples(state));
    return hideUnapproved ? withoutUnapprovedProjects(shown) : shown;
  }, [examplesVisible, hideUnapproved, state]);
  return { state: visible, examplesVisible };
}
