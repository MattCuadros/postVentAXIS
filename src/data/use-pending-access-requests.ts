"use client";

import { useEffect, useState } from "react";
import { hasGoogleSession } from "@/data/google-auth";
import { supabaseBrowser } from "@/lib/supabase/browser";

/** Avisa que las solicitudes de acceso cambiaron (se dio de alta o se rechazó una) para recontar. */
export const ACCESS_REQUESTS_CHANGED = "postventaxis:solicitudes";

export function notifyAccessRequestsChanged() {
  window.dispatchEvent(new Event(ACCESS_REQUESTS_CHANGED));
}

/**
 * Cantidad de solicitudes de acceso pendientes (`list_access_requests`, ADMIN y ENCARGADO). Solo
 * con sesión real; se recuenta al volver a la pestaña, cada minuto y cuando se resuelve una.
 * `enabled = false` no consulta nada (perfiles sin acceso a las solicitudes).
 */
export function usePendingAccessRequests(enabled: boolean): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled || !hasGoogleSession()) return;
    let cancelled = false;
    const load = () => {
      void supabaseBrowser()
        .rpc("list_access_requests")
        .then(({ data, error }) => {
          if (!cancelled && !error) setCount(Array.isArray(data) ? data.length : 0);
        }, () => undefined);
    };
    load();
    const onFocus = () => document.visibilityState === "visible" && load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener(ACCESS_REQUESTS_CHANGED, load);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(ACCESS_REQUESTS_CHANGED, load);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [enabled]);

  return enabled ? count : 0;
}
