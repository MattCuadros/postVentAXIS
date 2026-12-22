"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import { buttonClassName } from "@/components/ui/button";
import { OnboardingProgressBar } from "@/components/session/onboarding-progress-bar";
import { SixaDialog } from "@/components/session/sixa-dialog";
import { markGreeted } from "@/data/daily-greeting";
import { useOnboardingCapsules } from "@/data/use-onboarding-capsules";
import { useSession } from "@/data/session-context";
import { ONBOARDING_HREF } from "@/lib/capsules";
import { todayIso } from "@/lib/format";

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
    // Sin almacenamiento la bienvenida vuelve a aparecer al cambiar de pantalla; no es un problema.
  }
}

/** Al salir de la sesión: la bienvenida vuelve a aparecer en el próximo ingreso. */
export function forgetOnboardingDismissed() {
  try {
    sessionStorage.removeItem(DISMISS_KEY);
  } catch {
    // Sin almacenamiento no hay nada que olvidar.
  }
}

/**
 * Bienvenida al Onboarding (todos los perfiles con cápsulas): una ventana con Sixa que aparece al
 * ingresar mientras la persona no haya visto el 100 % de sus cápsulas. Se cierra con «Más tarde»,
 * la X, Esc o al ir al Onboarding, y no vuelve hasta el próximo ingreso. No aparece en «Ver como».
 */
export function OnboardingWelcome() {
  const { realUser, viewAs } = useSession();
  const { enabled, state } = useOnboardingCapsules();
  const pathname = usePathname() ?? "";
  const [dismissed, setDismissed] = useState<string | null>(() => readDismissed());
  const titleId = useId();

  const href = realUser ? ONBOARDING_HREF[realUser.role] : undefined;
  const progress = state.status === "lista" ? state.progress : null;
  const show = Boolean(
    enabled && realUser && viewAs === null && href && !pathname.startsWith(href) && dismissed !== realUser.id
      && progress && progress.total > 0 && !progress.complete,
  );

  if (!show || !realUser || !href || !progress) return null;
  const userId = realUser.id;
  const firstName = realUser.name.split(" ")[0];
  const starting = progress.seen === 0;
  const left = progress.total - progress.seen;

  function close() {
    writeDismissed(userId);
    // Sixa ya saludó hoy: si completa el Onboarding enseguida, el saludo diario espera a mañana.
    markGreeted(userId, todayIso());
    setDismissed(userId);
  }

  return (
    <SixaDialog
      labelledBy={titleId}
      badge={`Onboarding · ${progress.seen} de ${progress.total}`}
      image={starting ? "saludo" : "celebra"}
      onClose={close}
    >
      <p className="text-xs font-bold uppercase tracking-wider text-brand-orange-ink">Tu Onboarding en PostventAXIS</p>
      <h2 id={titleId} className="mt-1 text-xl">
        {starting ? `¡Hola, ${firstName}! Soy Sixa` : `¡Qué bueno verte, ${firstName}!`}
      </h2>
      <p className="mt-2 text-sm text-ink-secondary">
        {starting
          ? `Te acompaño en ${progress.total} cápsulas de 1 a 2 minutos para que aprendas a usar PostventAXIS en tu perfil.`
          : `Vas muy bien. Te ${left === 1 ? "falta 1 cápsula" : `faltan ${left} cápsulas`} para completar tu Onboarding.`}
      </p>
      <OnboardingProgressBar progress={progress} className="mt-4" />
      <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
        <Link href={href} onClick={close} className={buttonClassName({ size: "lg", className: "sm:flex-1" })}>
          {starting ? "Empezar el Onboarding" : "Continuar donde quedé"}
        </Link>
        <button type="button" onClick={close} className={buttonClassName({ variant: "ghost", size: "lg" })}>
          Más tarde
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-ink-meta">Siempre lo encuentras en Ayuda → Onboarding.</p>
    </SixaDialog>
  );
}
