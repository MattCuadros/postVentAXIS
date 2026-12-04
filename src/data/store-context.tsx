"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, useSyncExternalStore, type Dispatch, type ReactNode } from "react";
import { clearState, getStorageError, loadState, saveState, STORAGE_KEY, subscribeStorageError } from "@/data/persistence";
import { hasGoogleSession } from "@/data/google-auth";
import { loadRemoteSnapshot } from "@/data/remote";
import { createSeedState, reducer, type DataAction, type DataState } from "@/data/store";

interface DataContextValue {
  state: DataState;
  dispatch: Dispatch<DataAction>;
  /** Borra lo guardado en este navegador y vuelve a los datos de ejemplo. */
  resetData: () => void;
  /** Mensaje si el último guardado local falló (ej. almacenamiento lleno). */
  storageError: string | null;
  /** Vuelve a leer los datos reales de Supabase (con sesión de Google). */
  refreshRemote: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

const noopSubscribe = () => () => {};

export function DataProvider({ children }: { children: ReactNode }) {
  // false en el servidor y durante la hidratación; true ya montado en el navegador.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  // En el navegador parte desde lo guardado; en el servidor, desde los datos de ejemplo.
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    typeof window === "undefined" ? createSeedState() : (loadState() ?? createSeedState()),
  );
  const storageError = useSyncExternalStore(subscribeStorageError, getStorageError, () => null);
  // Con sesión real, la primera lectura de Supabase debe terminar antes de mostrar la app: sin
  // ella, la persona en sesión (que vive en Supabase) aún no está y se la mandaría al ingreso.
  const [firstRemoteLoad, setFirstRemoteLoad] = useState<"pendiente" | "lista">("pendiente");

  useEffect(() => {
    if (mounted) saveState(state);
  }, [mounted, state]);

  // Otra pestaña guardó cambios: se adoptan aquí también.
  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY) return;
      dispatch({ type: "REPLACE_STATE", state: loadState(event.newValue) ?? createSeedState() });
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const refreshRemote = useCallback(async () => {
    try {
      const snapshot = await loadRemoteSnapshot();
      // Sin sesión real (o sin respuesta) se quitan los datos reales que hubiera en memoria.
      if (snapshot || !hasGoogleSession()) dispatch({ type: "MERGE_REMOTE", snapshot });
    } catch {
      // Sin conexión: se conserva lo último leído.
    }
  }, []);

  // Datos reales: al abrir la app y al volver a la pestaña (como máximo una vez por minuto).
  useEffect(() => {
    if (!mounted) return;
    let last = 0;
    const load = () => {
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      void refreshRemote();
    };
    void refreshRemote().finally(() => setFirstRemoteLoad("lista"));
    last = Date.now();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [mounted, refreshRemote]);

  const resetData = useCallback(() => {
    clearState();
    dispatch({ type: "REPLACE_STATE", state: createSeedState() });
  }, []);

  const value = useMemo(() => ({ state, dispatch, resetData, storageError, refreshRemote }), [state, resetData, storageError, refreshRemote]);

  // Hasta montar no se conocen los datos guardados: no se renderiza nada para evitar
  // mostrar (y parpadear) los datos de ejemplo antes de los reales.
  const ready = mounted && (firstRemoteLoad === "lista" || !hasGoogleSession());
  return <DataContext.Provider value={value}>{ready ? children : null}</DataContext.Provider>;
}

export function useDataContext(): DataContextValue {
  const context = useContext(DataContext);
  if (context === null) {
    throw new Error("useDataContext must be used within a DataProvider");
  }

  return context;
}
