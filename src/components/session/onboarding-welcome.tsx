"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { buttonClassName } from "@/components/ui/button";
import { CloseIcon } from "@/components/ui/icons";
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
    // Sin almacenamiento la bienvenida vuelve a aparecer al cambiar de pantalla; no es un problema.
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const href = realUser ? ONBOARDING_HREF[realUser.role] : undefined;
  const progress = state.status === "lista" ? state.progress : null;
  const show = Boolean(
    enabled && realUser && viewAs === null && href && !pathname.startsWith(href) && dismissed !== realUser.id
      && progress && progress.total > 0 && !progress.complete,
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (show && dialog && !dialog.open) dialog.showModal();
  }, [show]);

  if (!show || !realUser || !href || !progress) return null;
  const userId = realUser.id;
  const firstName = realUser.name.split(" ")[0];
  const starting = progress.seen === 0;
  const left = progress.total - progress.seen;

  function close() {
    writeDismissed(userId);
    setDismissed(userId);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-block bg-surface p-0 text-ink shadow-raised animate-pop-in backdrop:bg-[#001033]/55 backdrop:backdrop-blur-sm motion-reduce:animate-none"
      onCancel={(event) => { event.preventDefault(); close(); }}
    >
      <div className="relative h-60 overflow-hidden bg-gradient-to-br from-[#0A44C2] via-accent to-[#001F5C]">
        <span aria-hidden className="absolute -left-10 -top-12 h-40 w-40 rounded-full bg-brand-orange/25 blur-3xl" />
        <span aria-hidden className="absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6E95FF]/45 blur-3xl" />
        <span aria-hidden className="absolute bottom-6 left-8 h-1.5 w-1.5 rounded-full bg-white/70" />
        <span aria-hidden className="absolute right-12 top-10 h-1 w-1 rounded-full bg-white/80" />
        <span aria-hidden className="absolute right-20 bottom-14 h-2 w-2 rounded-full bg-brand-orange/80" />
        <span className="absolute left-4 top-4 rounded-pill bg-white/15 px-3 py-1 text-xs font-bold text-white backdrop-blur">
          Onboarding · {progress.seen} de {progress.total}
        </span>
        <button
          type="button"
          aria-label="Cerrar"
          onClick={close}
          className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white"
        >
          <CloseIcon />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- ilustración fija y liviana (webp). */}
        <img
          src={starting ? "/sixa/saludo.webp" : "/sixa/celebra.webp"}
          alt="Sixa, la guía de PostventAXIS"
          width={367}
          height={480}
          className="absolute bottom-0 left-1/2 h-56 w-auto -translate-x-1/2 drop-shadow-[0_18px_24px_rgba(0,16,51,0.45)] animate-sixa-float motion-reduce:animate-none"
        />
      </div>

      <div className="px-6 pb-6 pt-5">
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
      </div>

      <div aria-hidden className="flex h-1.5">
        <span className="w-[58%] bg-brand-gray" />
        <span className="w-[30%] bg-accent" />
        <span className="w-[12%] bg-brand-orange" />
      </div>
    </dialog>
  );
}
