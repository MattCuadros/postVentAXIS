"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { COSTUMES } from "@/components/session/sixa-costumes";
import { SixaScene } from "@/components/session/sixa-scenes";
import { CloseIcon } from "@/components/ui/icons";
import { todayIso } from "@/lib/format";
import { cn } from "@/lib/cn";
import { seasonFor } from "@/lib/sixa-seasons";

interface SixaDialogProps {
  labelledBy: string;
  badge: string;
  image: "saludo" | "celebra";
  /** Se llama con la X y con Esc. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * Ventana con Sixa (bienvenida al Onboarding y saludo diario). Se abre al montarse. Según la fecha
 * lleva la decoración y los accesorios de la campaña vigente (`seasonFor`).
 */
export function SixaDialog({ labelledBy, badge, image, onClose, children }: SixaDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const today = todayIso();
  const season = seasonFor(today);
  const costume = season ? COSTUMES[season] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      className="m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-block bg-surface p-0 text-ink shadow-raised animate-pop-in backdrop:bg-[#001033]/55 backdrop:backdrop-blur-sm motion-reduce:animate-none"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <div className="relative h-60 overflow-hidden bg-gradient-to-br from-[#0A44C2] via-accent to-[#001F5C]">
        <span aria-hidden className="absolute -left-10 -top-12 h-40 w-40 rounded-full bg-brand-orange/25 blur-3xl" />
        <span aria-hidden className="absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6E95FF]/45 blur-3xl" />
        {season ? <SixaScene season={season} isoDate={today} /> : (
          <>
            <span aria-hidden className="absolute bottom-6 left-8 h-1.5 w-1.5 rounded-full bg-white/70" />
            <span aria-hidden className="absolute right-12 top-10 h-1 w-1 rounded-full bg-white/80" />
            <span aria-hidden className="absolute right-20 bottom-14 h-2 w-2 rounded-full bg-brand-orange/80" />
          </>
        )}
        <span className="absolute left-4 top-4 z-10 rounded-pill bg-[#001F5C]/55 px-3 py-1 text-xs font-bold text-white backdrop-blur">
          {badge}
        </span>
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#001F5C]/55 text-white transition-colors hover:bg-[#001F5C] focus-visible:ring-2 focus-visible:ring-white"
        >
          <CloseIcon />
        </button>
        {/* Centrada con márgenes: la animación usa transform y anularía un translate. */}
        <div className="absolute inset-x-0 bottom-0 mx-auto h-56 w-fit drop-shadow-[0_18px_24px_rgba(0,16,51,0.45)] animate-sixa-float motion-reduce:animate-none">
          {costume?.back ? <CostumeLayer>{costume.back}</CostumeLayer> : null}
          {/* eslint-disable-next-line @next/next/no-img-element -- ilustración fija y liviana (webp). */}
          <img
            src={`/sixa/${image}.webp`}
            alt="Sixa, la guía de PostventAXIS"
            width={367}
            height={480}
            className={cn("relative h-56 w-auto max-w-none", costume?.hidesHalo && "[clip-path:inset(7.4%_0_0_0)]")}
          />
          {costume ? <CostumeLayer>{costume.front}</CostumeLayer> : null}
        </div>
      </div>

      <div className="px-6 pb-6 pt-5">{children}</div>

      <div aria-hidden className="flex h-1.5">
        <span className="w-[58%] bg-brand-gray" />
        <span className="w-[30%] bg-accent" />
        <span className="w-[12%] bg-brand-orange" />
      </div>
    </dialog>
  );
}

/** Accesorios en las mismas coordenadas de la ilustración (367×480). */
function CostumeLayer({ children }: { children: ReactNode }) {
  return <svg aria-hidden viewBox="0 0 367 480" className="absolute inset-0 h-full w-full overflow-visible">{children}</svg>;
}
