"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { buttonClassName } from "@/components/ui/button";
import { CloseIcon, PlayIcon } from "@/components/ui/icons";
import { OnboardingProgressBar } from "@/components/session/onboarding-progress-bar";
import { useOnboardingCapsules } from "@/data/use-onboarding-capsules";
import { useSession } from "@/data/session-context";
import { ONBOARDING_HREF } from "@/lib/capsules";

const DISMISS_KEY = "postventaxis:onboarding-mas-tarde";

function readDismissed(): string | null {
  try {
    return sessionStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

function writeDismissed(userId: string) {
  try {
    sessionStorage.setItem(DISMISS_KEY, userId);
  } catch {
    // Sin almacenamiento el banner vuelve a aparecer al cambiar de pantalla; no es un problema.
  }
}

/**
 * Banner del Onboarding al ingresar (Coordinador y Jefe PostVenta): muestra el avance hasta que la
 * persona ve el 100 % de sus cápsulas. «Más tarde» lo oculta hasta la próxima vez que ingrese.
 */
export function OnboardingBanner() {
  const { realUser, viewAs } = useSession();
  const { enabled, state } = useOnboardingCapsules();
  const pathname = usePathname() ?? "";
  const [dismissed, setDismissed] = useState<string | null>(() => readDismissed());

  if (!enabled || !realUser || viewAs !== null || state.status !== "lista") return null;
  const href = ONBOARDING_HREF[realUser.role];
  if (!href || pathname.startsWith(href) || dismissed === realUser.id) return null;
  const { progress } = state;
  if (progress.total === 0 || progress.complete) return null;

  function later() {
    if (!realUser) return;
    writeDismissed(realUser.id);
    setDismissed(realUser.id);
  }

  return (
    <section aria-label="Onboarding" className="border-b border-line-soft bg-brand-orange-soft px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-orange text-white">
            <PlayIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-ink">
              {progress.seen === 0 ? "Te damos la bienvenida: revisa tu Onboarding" : "Sigue con tu Onboarding"}
            </p>
            <p className="text-xs text-ink-secondary">Cápsulas cortas para aprender a usar PostventAXIS en tu perfil.</p>
            <OnboardingProgressBar progress={progress} className="mt-2 max-w-md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href={href} className={buttonClassName({ size: "md" })}>
            {progress.seen === 0 ? "Empezar" : "Continuar"}
          </Link>
          <button
            type="button"
            onClick={later}
            className="flex h-10 items-center gap-1 rounded-md px-3 text-sm font-bold text-accent hover:bg-accent-soft"
          >
            <CloseIcon aria-hidden className="h-4 w-4" />
            Más tarde
          </button>
        </div>
      </div>
    </section>
  );
}
