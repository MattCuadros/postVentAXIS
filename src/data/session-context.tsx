"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { useDataContext } from "@/data/store-context";
import type { Role, User } from "@/types/domain";

/** Cookies de sesión simulada. El rol va aparte para que `src/proxy.ts` pueda rutear sin leer los datos locales. */
export const USER_COOKIE = "pv_user_id";
export const ROLE_COOKIE = "pv_role";
/** Unidad elegida por el Coordinador para ver la app como su propietario. */
export const VIEW_UNIT_COOKIE = "pv_vista_unidad";
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

interface SessionContextValue {
  /**
   * Usuario con el que se muestra la app. Normalmente es quien ingresó; si el Coordinador
   * navega en la sección de otro perfil, es ese perfil (ver `viewAs`).
   */
  user: User | null;
  role: Role | null;
  /** Quien ingresó de verdad (para el encabezado, Mi perfil y salir). */
  realUser: User | null;
  /** Perfil con el que el Coordinador está viendo la app, o null si es el suyo. */
  viewAs: Exclude<Role, "ADMIN"> | null;
  /** Quien actúa en cada cambio: siempre la persona real (el historial registra al Coordinador). */
  actorId: string | null;
  /** Unidad elegida para ver la app como su propietario. */
  viewUnitId: string | null;
  setViewUnit: (unitId: string | null) => void;
  setUser: (userId: string | null) => void;
}

/** Perfil que corresponde a la sección (ruta) para el Coordinador. */
export function viewRoleForPath(pathname: string): Exclude<Role, "ADMIN"> | null {
  if (pathname === "/encargado" || pathname.startsWith("/encargado/")) return "ENCARGADO";
  if (pathname === "/supervisor" || pathname.startsWith("/supervisor/")) return "SUPERVISOR";
  if (pathname === "/gerencia" || pathname.startsWith("/gerencia/")) return "GERENTE";
  if (pathname === "/admin-obra" || pathname.startsWith("/admin-obra/")) return "ADMIN_OBRA";
  if (pathname === "/propietario" || pathname.startsWith("/propietario/")) return "PROPIETARIO";
  return null;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

function getCookie(name: string): string | null {
  const prefix = `${encodeURIComponent(name)}=`;
  const cookie = document.cookie.split("; ").find((item) => item.startsWith(prefix));
  return cookie === undefined ? null : decodeURIComponent(cookie.slice(prefix.length));
}

function writeCookie(name: string, value: string | null): void {
  document.cookie = value === null
    ? `${name}=; path=/; max-age=0`
    : `${name}=${encodeURIComponent(value)}; path=/; max-age=${ONE_YEAR_IN_SECONDS}; samesite=lax`;
}

const listeners = new Set<() => void>();

function subscribeToCookie(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => listeners.delete(onStoreChange);
}

function getCookieSnapshot(): string | null {
  return getCookie(USER_COOKIE);
}

function getServerCookieSnapshot(): string | null {
  return null;
}

function getViewUnitSnapshot(): string | null {
  return getCookie(VIEW_UNIT_COOKIE);
}

function notifyCookieChange(): void {
  for (const listener of listeners) listener();
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { state } = useDataContext();
  const pathname = usePathname();
  const userId = useSyncExternalStore(subscribeToCookie, getCookieSnapshot, getServerCookieSnapshot);
  const viewUnitId = useSyncExternalStore(subscribeToCookie, getViewUnitSnapshot, getServerCookieSnapshot);
  // Un usuario desactivado (o eliminado de los datos locales) queda sin sesión.
  const realUser = useMemo(() => state.users.find((item) => item.id === userId && item.active) ?? null, [state.users, userId]);
  const viewAs = realUser?.role === "ADMIN" ? viewRoleForPath(pathname ?? "") : null;

  // El Coordinador en la sección de otro perfil: un usuario "como" ese perfil. Como
  // encargado, todas las zonas; como administrador de obra, todas las obras; como propietario,
  // el titular de la unidad elegida (sus cambios igual se registran a nombre del Coordinador).
  const user = useMemo(() => {
    if (!realUser || viewAs === null) return realUser;
    if (viewAs === "ENCARGADO") return { ...realUser, role: "ENCARGADO" as const, zoneIds: state.zones.map((zone) => zone.id) };
    if (viewAs === "SUPERVISOR") return { ...realUser, role: "SUPERVISOR" as const, zoneIds: state.zones.map((zone) => zone.id) };
    if (viewAs === "GERENTE") return { ...realUser, role: "GERENTE" as const, zoneIds: [], projectIds: [] };
    if (viewAs === "ADMIN_OBRA") return { ...realUser, role: "ADMIN_OBRA" as const, projectIds: state.projects.map((project) => project.id) };
    const unit = state.units.find((item) => item.id === viewUnitId);
    const owner = unit?.ownerId ? state.users.find((item) => item.id === unit.ownerId && item.active) : undefined;
    return owner ?? { ...realUser, role: "PROPIETARIO" as const, zoneIds: [], projectIds: [] };
  }, [realUser, viewAs, viewUnitId, state.zones, state.projects, state.units, state.users]);

  const setViewUnit = useCallback((unitId: string | null) => {
    writeCookie(VIEW_UNIT_COOKIE, unitId);
    notifyCookieChange();
  }, []);

  const setUser = useCallback((nextUserId: string | null) => {
    const nextUser = state.users.find((item) => item.id === nextUserId && item.active) ?? null;
    writeCookie(USER_COOKIE, nextUser?.id ?? null);
    writeCookie(ROLE_COOKIE, nextUser?.role ?? null);
    notifyCookieChange();
  }, [state.users]);

  const value = useMemo<SessionContextValue>(() => ({
    user,
    role: user?.role ?? null,
    realUser,
    viewAs,
    actorId: realUser?.id ?? null,
    viewUnitId,
    setViewUnit,
    setUser,
  }), [user, realUser, viewAs, viewUnitId, setViewUnit, setUser]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (context === null) {
    throw new Error("useSession must be used within a SessionProvider");
  }

  return context;
}
