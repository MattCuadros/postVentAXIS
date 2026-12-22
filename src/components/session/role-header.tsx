"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AxisLogo } from "@/components/brand/axis-logo";
import { hasGoogleSession, signOutGoogle } from "@/data/google-auth";
import { useSession } from "@/data/session-context";
import { UserAvatar } from "@/components/session/user-avatar";
import { ViewAsBanner, ViewAsSelect } from "@/components/session/view-as";
import { HelpMenu } from "@/components/session/help-menu";
import { OnboardingTour } from "@/components/session/onboarding-tour";
import { DailyGreeting } from "@/components/session/daily-greeting";
import { forgetOnboardingDismissed, OnboardingWelcome } from "@/components/session/onboarding-welcome";
import { forgetGreeted } from "@/data/daily-greeting";
import { useDataContext } from "@/data/store-context";
import { useCoordinatorExamples } from "@/data/use-show-examples";
import { unitLabel } from "@/lib/format";
import { ROLE_HOME } from "@/lib/role-home";
import type { User } from "@/types/domain";


/** Encabezado común a los tres roles: logo, nombre de la app y menú de usuario. */
export function RoleHeader() {
  const router = useRouter();
  // El encabezado siempre muestra a quien ingresó (aunque esté viendo la app como otro perfil).
  const { realUser: user, setUser } = useSession();
  const { state, resetData, storageError, refreshRemote } = useDataContext();
  const [wantsExamples, setWantsExamples] = useCoordinatorExamples();
  // Solo el Coordinador con sesión real elige ver los datos de ejemplo; en pruebas ya se ven siempre.
  const canToggleExamples = user?.role === "ADMIN" && (state.remote?.users ?? []).includes(user.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  // Publica la altura real del encabezado fijo para que el menú lateral quede justo debajo.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(([entry]) => {
      root.style.setProperty("--role-header-height", `${Math.ceil(entry.borderBoxSize[0]?.blockSize ?? header.offsetHeight)}px`);
    });
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--role-header-height");
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  // Sesión con un usuario que ya no existe en los datos locales o que fue desactivado: fuera.
  useEffect(() => {
    if (user !== null) return;
    // Con sesión de Google vigente, el perfil se vuelve a traer del directorio (este navegador
    // puede no tenerlo aún); /auth/listo cierra la sesión si el usuario ya no corresponde.
    if (hasGoogleSession()) {
      router.replace("/auth/listo");
      return;
    }
    setUser(null);
    router.replace("/login");
  }, [user, setUser, router]);

  /** En el próximo ingreso, Sixa vuelve a aparecer. */
  function forgetSixa() {
    forgetGreeted();
    forgetOnboardingDismissed();
  }

  function handleReset() {
    const confirmed = window.confirm(
      "Se borrarán todos los cambios guardados en este navegador (usuarios, obras, unidades, equipos y requerimientos) y se cargarán los datos de ejemplo. ¿Continuar?",
    );
    if (!confirmed) return;
    setMenuOpen(false);
    resetData();
    forgetSixa();
    void signOutGoogle();
    setUser(null);
    router.replace("/login");
  }

  function subtitle(current: User): string {
    // El Coordinador también es encargado zonal de todas las zonas (puede hacer lo mismo).
    if (current.role === "ADMIN") return "Coordinador · Jefe PostVenta de todas las zonas";
    if (current.role === "GERENTE") return "Gerente · todas las zonas (solo lectura)";
    if (current.role === "ADMIN_OBRA") {
      const names = state.projects.filter((project) => current.projectIds.includes(project.id)).map((project) => project.name);
      return ["Administrador de obra", ...names].join(" · ");
    }
    if (current.role === "ENCARGADO" || current.role === "SUPERVISOR") {
      const names = state.zones.filter((zone) => current.zoneIds.includes(zone.id)).map((zone) => zone.name);
      return [current.role === "ENCARGADO" ? "Jefe PostVenta" : "Supervisor", ...names].join(" · ");
    }
    return state.units.filter((unit) => unit.ownerId === current.id).map(unitLabel).join(" · ");
  }

  async function handleLogout() {
    setMenuOpen(false);
    await signOutGoogle();
    // Sin sesión real, los datos reales dejan de estar en memoria.
    await refreshRemote();
    setUser(null);
    forgetSixa();
    router.replace("/login");
  }

  function handleUserChange(userId: string) {
    const nextUser = state.users.find((item) => item.id === userId && item.active);
    if (nextUser === undefined) return;
    setMenuOpen(false);
    setUser(nextUser.id);
    router.replace(ROLE_HOME[nextUser.role]);
  }

  return (
    <>
    <header className="translucent-surface sticky top-0 z-30 bg-surface/80 shadow-[0_5px_16px_rgba(0,31,92,0.06)] backdrop-blur-md backdrop-saturate-150" ref={headerRef}>
      <div className="flex w-full items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-5">
          <AxisLogo width={120} priority />
          <span className="hidden text-lg font-bold text-accent sm:inline">PostventAXIS</span>
        </div>

        {user && (
          <div className="flex items-center gap-3">
          <ViewAsSelect />
          <HelpMenu user={user} />
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex items-center gap-3 rounded-md p-1 text-right transition duration-150 ease-axis-out hover:bg-surface-secondary active:scale-[0.98]"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="hidden flex-col sm:flex">
                <span className="text-sm font-bold text-ink">{user.name}</span>
                <span className="text-xs text-ink-secondary">{subtitle(user)}</span>
              </span>
              <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size={40} />
              <span className="sr-only">Menú de {user.name}</span>
            </button>

            {menuOpen && (
              <div role="menu" className="absolute right-0 top-full z-20 mt-2 w-72 origin-top-right rounded-lg border border-line-soft bg-surface p-4 shadow-raised animate-menu-in">
                <div className="sm:hidden">
                  <p className="text-sm font-bold text-ink">{user.name}</p>
                  <p className="text-xs text-ink-secondary">{subtitle(user)}</p>
                  <hr className="my-3 border-line-soft" />
                </div>
                {process.env.NODE_ENV === "development" && (
                  <label className="mb-3 flex flex-col gap-1 text-xs font-bold text-ink-secondary" htmlFor="development-user-switcher">
                    Cambiar usuario (desarrollo)
                    <select
                      id="development-user-switcher"
                      className="h-10 rounded-md border border-line bg-surface px-3 text-sm font-normal text-ink"
                      value={user.id}
                      onChange={(event) => handleUserChange(event.target.value)}
                    >
                      {state.users.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                )}
                <Link
                  href="/perfil"
                  role="menuitem"
                  className="block w-full rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-accent-soft"
                  onClick={() => setMenuOpen(false)}
                >
                  Mi perfil
                </Link>
                {canToggleExamples && (
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={wantsExamples}
                    className="w-full rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-accent-soft"
                    onClick={() => {
                      setWantsExamples(!wantsExamples);
                      setMenuOpen(false);
                    }}
                  >
                    {wantsExamples ? "Ocultar datos de ejemplo" : "Mostrar datos de ejemplo"}
                    <span className="block text-xs text-ink-meta">{wantsExamples ? "Se ven con el distintivo «Ejemplo», solo en este navegador." : "Hoy están ocultos para todos."}</span>
                  </button>
                )}
                {(user.role === "ADMIN" || process.env.NODE_ENV === "development") && (
                  <button
                    type="button"
                    role="menuitem"
                    className="w-full rounded-md px-3 py-2 text-left text-sm text-danger hover:bg-danger/5"
                    onClick={handleReset}
                  >
                    Restablecer datos de ejemplo
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="w-full rounded-md px-3 py-2 text-left text-sm font-bold text-accent hover:bg-accent-soft"
                  onClick={handleLogout}
                >
                  Salir
                </button>
              </div>
            )}
          </div>
          </div>
        )}
      </div>
      <ViewAsBanner />
      {storageError && (
        <p role="alert" className="border-t border-warning/30 bg-warning/10 px-4 py-2 text-sm text-warning sm:px-6 lg:px-8">
          {storageError}
        </p>
      )}
    </header>
    <OnboardingWelcome />
    <DailyGreeting />
    {/* Fuera del encabezado: su desenfoque de fondo encerraría al panel fijo. */}
    <OnboardingTour />
    </>
  );
}
