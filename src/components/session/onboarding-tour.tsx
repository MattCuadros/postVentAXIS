"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClassName } from "@/components/ui/button";
import { CheckIcon, CloseIcon } from "@/components/ui/icons";
import { hasGoogleSession } from "@/data/google-auth";
import { loadOnboarding, saveOnboarding } from "@/data/onboarding";
import { useSession } from "@/data/session-context";
import { useDataContext } from "@/data/store-context";
import { cn } from "@/lib/cn";
import {
  chaptersFor, dismissTour, emptyProgress, isTourActive, markChapter, pendingChapters, resolvedCount, restartTour,
  shouldWelcome, type ChapterState, type OnboardingProgress,
} from "@/lib/onboarding";
import { ROLE_HOME } from "@/lib/role-home";

/** Evento con que el menú «Ayuda» vuelve a abrir el recorrido. */
export const OPEN_TOUR_EVENT = "postventaxis:abrir-recorrido";

export function openOnboardingTour(): void {
  window.dispatchEvent(new Event(OPEN_TOUR_EVENT));
}

/** Navegador manejado por pruebas automáticas: no se abre la bienvenida sola (sí desde Ayuda). */
function isAutomated(): boolean {
  return typeof navigator !== "undefined" && navigator.webdriver === true;
}

/**
 * Bienvenida y recorrido guiado por capítulos según el perfil de quien ingresó. Aparece la primera
 * vez en la pantalla inicial; cada capítulo se marca como visto o se salta, y todo el recorrido se
 * puede descartar. Mientras el Coordinador usa «Ver como», no se muestra.
 */
export function OnboardingTour() {
  const { realUser: user, viewAs } = useSession();
  const { state } = useDataContext();
  const pathname = usePathname() ?? "";
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [progress, setProgress] = useState<OnboardingProgress | null>(null);
  const [expanded, setExpanded] = useState(true);
  const [openChapter, setOpenChapter] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  const userId = user?.id ?? null;
  const realSession = userId !== null && (state.remote?.users ?? []).includes(userId);

  useEffect(() => {
    if (userId === null) return;
    let cancelled = false;
    void loadOnboarding(userId, realSession && hasGoogleSession()).then((saved) => {
      if (cancelled) return;
      setProgress(saved);
      setLoadedFor(userId);
    });
    return () => { cancelled = true; };
  }, [userId, realSession]);

  useEffect(() => {
    if (user === null) return;
    const role = user.role;
    const userKey = user.id;
    function onOpen() {
      setProgress((current) => {
        const next = restartTour(current, role);
        void saveOnboarding(userKey, realSession && hasGoogleSession(), next);
        return next;
      });
      setExpanded(true);
      setFinished(false);
      setOpenChapter(null);
    }
    window.addEventListener(OPEN_TOUR_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, onOpen);
  }, [user, realSession]);

  if (user === null || viewAs !== null || loadedFor !== user.id) return null;
  const role = user.role;
  const currentUserId = user.id;
  const chapters = chaptersFor(role);

  function save(next: OnboardingProgress) {
    setProgress(next);
    void saveOnboarding(currentUserId, realSession && hasGoogleSession(), next);
  }

  function resolve(chapterId: string, chapterState: ChapterState) {
    const next = markChapter(progress, role, chapterId, chapterState);
    save(next);
    if (next.finishedAt !== null) setFinished(true);
    setOpenChapter(pendingChapters(next, role)[0]?.id ?? null);
  }

  if (finished) {
    return (
      <aside aria-label="Recorrido guiado" className={PANEL_CLASS}>
        <div className="flex items-start gap-3 p-4">
          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success/10 text-success"><CheckIcon className="h-5 w-5" /></span>
          <div className="flex-1">
            <p className="font-bold text-ink">¡Terminaste el recorrido!</p>
            <p className="mt-1 text-sm text-ink-secondary">Si lo quieres repasar, ábrelo de nuevo desde <strong>Ayuda</strong>.</p>
          </div>
          <button type="button" className="rounded-md p-1 text-ink-meta hover:bg-surface-secondary" onClick={() => setFinished(false)}>
            <CloseIcon className="h-4 w-4" /><span className="sr-only">Cerrar</span>
          </button>
        </div>
      </aside>
    );
  }

  if (shouldWelcome(progress)) {
    if (pathname !== ROLE_HOME[role] || isAutomated()) return null;
    const firstName = user.name.split(" ")[0];
    return (
      <section aria-label="Bienvenida" className="border-b border-line-soft bg-accent-soft px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-lg font-bold text-accent">{firstName}, te damos la bienvenida a PostventAXIS</p>
            <p className="text-sm text-ink-secondary">
              Te mostramos en {chapters.length} capítulos lo más importante para tu trabajo. Puedes saltar los que ya conozcas.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button type="button" onClick={() => { save(emptyProgress()); setExpanded(true); setOpenChapter(chapters[0]?.id ?? null); }}>
              Empezar recorrido
            </Button>
            <Button type="button" variant="secondary" onClick={() => save(dismissTour(null))}>Ya conozco la app</Button>
          </div>
        </div>
      </section>
    );
  }

  if (!isTourActive(progress, role)) return null;
  const done = resolvedCount(progress, role);
  const activeId = openChapter ?? pendingChapters(progress, role)[0]?.id ?? null;

  if (!expanded) {
    return (
      <button
        type="button"
        className="fixed right-4 top-[calc(var(--role-header-height,4rem)+0.75rem)] z-40 sm:bottom-4 sm:top-auto flex items-center gap-2 rounded-pill border border-accent bg-surface px-4 py-2 text-sm font-bold text-accent shadow-raised hover:bg-accent-soft"
        onClick={() => setExpanded(true)}
      >
        Recorrido guiado · {done} de {chapters.length}
      </button>
    );
  }

  return (
    <aside aria-label="Recorrido guiado" className={PANEL_CLASS}>
      <div className="flex items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
        <div>
          <p className="font-bold text-accent">Recorrido guiado</p>
          <p className="text-xs text-ink-meta">{done} de {chapters.length} capítulos</p>
        </div>
        <div className="flex gap-1">
          <button type="button" className="rounded-md px-2 py-1 text-xs font-bold text-accent hover:bg-accent-soft" onClick={() => setExpanded(false)}>Minimizar</button>
          <button type="button" className="rounded-md p-1 text-ink-meta hover:bg-surface-secondary" onClick={() => save(dismissTour(progress))}>
            <CloseIcon className="h-4 w-4" /><span className="sr-only">Cerrar recorrido</span>
          </button>
        </div>
      </div>
      <div className="h-1 bg-surface-secondary"><div className="h-1 bg-accent transition-[width]" style={{ width: `${(done / chapters.length) * 100}%` }} /></div>
      <ol className="max-h-[min(60vh,32rem)] overflow-y-auto p-2">
        {chapters.map((chapter, index) => {
          const chapterState = progress?.chapters[chapter.id];
          const isOpen = activeId === chapter.id;
          return (
            <li key={chapter.id} className={cn("rounded-md", isOpen && "bg-surface-secondary")}>
              <button
                type="button"
                aria-expanded={isOpen}
                className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left"
                onClick={() => setOpenChapter(isOpen ? null : chapter.id)}
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                    chapterState === "HECHO" ? "border-success bg-success text-white" : chapterState === "SALTADO" ? "border-line text-ink-meta" : "border-accent text-accent",
                  )}
                >
                  {chapterState === "HECHO" ? <CheckIcon className="h-4 w-4" /> : index + 1}
                </span>
                <span className={cn("flex-1 text-sm font-bold", chapterState ? "text-ink-meta" : "text-ink")}>{chapter.title}</span>
                {chapterState && <span className="text-xs text-ink-meta">{chapterState === "HECHO" ? "Visto" : "Saltado"}</span>}
              </button>
              {isOpen && (
                <div className="px-3 pb-3 pl-11 text-sm">
                  <p className="text-ink-secondary">{chapter.summary}</p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-ink">
                    {chapter.steps.map((step) => <li key={step}>{step}</li>)}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {pathname !== chapter.href && (
                      <Link href={chapter.href} className={buttonClassName({ variant: "secondary", className: "h-9 px-4" })}>Ir a la pantalla</Link>
                    )}
                    {chapterState === undefined && (
                      <>
                        <Button type="button" className="h-9 px-4" onClick={() => resolve(chapter.id, "HECHO")}>Entendido</Button>
                        <Button type="button" variant="ghost" className="h-9 px-2" onClick={() => resolve(chapter.id, "SALTADO")}>Saltar capítulo</Button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="border-t border-line-soft px-4 py-2 text-right">
        <button type="button" className="text-xs font-bold text-ink-secondary hover:text-accent hover:underline" onClick={() => save(dismissTour(progress))}>
          Ya conozco la app: saltar todo
        </button>
      </div>
    </aside>
  );
}

const PANEL_CLASS =
  "fixed right-4 top-[calc(var(--role-header-height,4rem)+0.75rem)] z-40 sm:bottom-4 sm:top-auto w-[min(24rem,calc(100vw-2rem))] rounded-lg border border-line-soft bg-surface shadow-raised animate-menu-in";
