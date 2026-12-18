"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { CheckIcon, PlayIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { OnboardingProgressBar } from "@/components/session/onboarding-progress-bar";
import { signedUrls, videoUrl } from "@/data/capsules";
import { useOnboardingCapsules } from "@/data/use-onboarding-capsules";
import { useSession } from "@/data/session-context";
import {
  capsulesFor, formatDuration, groupByStage, reachedSeen, stageLabel, type TrainingCapsule,
} from "@/lib/capsules";
import { cn } from "@/lib/cn";

/** Las URLs firmadas duran 1 hora; pasado esto se pide una nueva al reproducir. */
const URLS_FRESH_MS = 50 * 60 * 1000;

type SignedUrls = { map: Record<string, string>; at: number };

/** URL del video ya firmada y todavía vigente, o undefined si hay que pedir otra. */
function freshUrl(urls: SignedUrls | null, path: string): string | undefined {
  return urls && Date.now() - urls.at < URLS_FRESH_MS ? urls.map[path] : undefined;
}

/** Reproduce con sonido. Si el navegador no deja partir solo, queda listo para apretar ▶. */
function start(video: HTMLVideoElement, url: string) {
  video.src = url;
  video.muted = false;
  video.volume = 1;
  void video.play().catch(() => undefined);
}

/**
 * Pantalla «Onboarding»: las cápsulas de Sixa del perfil con que se mira la pantalla y el avance de
 * quien ingresó. Una cápsula queda vista al llegar al 90 % del video. El video se reproduce aquí
 * mismo y parte dentro del clic de la persona, para que el navegador lo deje sonar.
 */
export function OnboardingCapsulesView() {
  const { user } = useSession();
  const { state, markSeen } = useOnboardingCapsules();
  const [urls, setUrls] = useState<SignedUrls | null>(null);
  const [selected, setSelected] = useState<TrainingCapsule | null>(null);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const marked = useRef(new Set<string>());

  const capsules = state.status === "lista" ? state.capsules : null;
  const visible = useMemo(() => (capsules && user ? capsulesFor(capsules, user.role) : []), [capsules, user]);
  const stages = useMemo(() => groupByStage(visible), [visible]);

  useEffect(() => {
    if (!capsules) return;
    let cancelled = false;
    const paths = capsules.flatMap((capsule) => [capsule.videoPath, ...(capsule.posterPath ? [capsule.posterPath] : [])]);
    void signedUrls(paths).then((map) => { if (!cancelled) setUrls({ map, at: Date.now() }); });
    return () => { cancelled = true; };
  }, [capsules]);

  useEffect(() => {
    if (selected) playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);

  async function play(capsule: TrainingCapsule) {
    setSelected(capsule);
    setFailed(false);
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const ready = freshUrl(urls, capsule.videoPath);
    // Con la URL a mano, el video parte en el mismo clic: así el navegador lo deja sonar.
    if (ready) return start(video, ready);
    const url = await videoUrl(capsule.videoPath);
    if (url) start(video, url);
    else setFailed(true);
  }

  function checkSeen(video: HTMLVideoElement, ended = false) {
    if (!selected || marked.current.has(selected.id)) return;
    if (!ended && !reachedSeen(video.currentTime, video.duration)) return;
    marked.current.add(selected.id);
    void markSeen(selected.id);
  }

  const seen = state.status === "lista" ? state.seen : null;
  const poster = (capsule: TrainingCapsule | null) => (capsule?.posterPath ? urls?.map[capsule.posterPath] : undefined);

  return (
    <div>
      <PageHeader
        title="Onboarding"
        subtitle="Cápsulas de 1 a 2 minutos, grabadas con Sixa, para aprender cada parte de tu perfil. Cada una queda vista al llegar casi al final."
      />

      {state.status === "cargando" && <ContentSkeleton label="Cargando cápsulas…" lines={4} />}
      {state.status === "sin-sesion" && (
        <Notice className="mt-6">Las cápsulas se ven al ingresar con tu cuenta de Google. Las sesiones de ejemplo no tienen videos.</Notice>
      )}
      {state.status === "error" && (
        <Notice tone="danger" className="mt-6">No pudimos cargar las cápsulas. Revisa tu conexión y vuelve a abrir esta página.</Notice>
      )}
      {state.status === "lista" && visible.length === 0 && (
        <Notice className="mt-6">Todavía no hay cápsulas para tu perfil.</Notice>
      )}

      {state.status === "lista" && state.progress.total > 0 && (
        <Card className="mt-6">
          <h2 className="text-base">{state.progress.complete ? "Completaste el Onboarding" : "Tu avance"}</h2>
          <OnboardingProgressBar progress={state.progress} className="mt-3" />
        </Card>
      )}

      {visible.length > 0 && (
        <div ref={playerRef} className={cn("mt-6 scroll-mt-6", !selected && "hidden")}>
          <Card className="p-0 overflow-hidden">
            <div className="relative aspect-video w-full bg-[#1E1E1E]">
              <video
                ref={videoRef}
                className="h-full w-full"
                poster={poster(selected)}
                controls
                playsInline
                preload="none"
                controlsList="nodownload"
                aria-label={selected ? `Cápsula: ${selected.title}` : "Cápsula"}
                onTimeUpdate={(event) => checkSeen(event.currentTarget)}
                onEnded={(event) => checkSeen(event.currentTarget, true)}
                onError={() => { if (selected) setFailed(true); }}
              />
              {failed && (
                <div role="status" className="absolute inset-0 flex items-center justify-center bg-[#1E1E1E] px-6 text-center text-sm text-white">
                  No pudimos abrir este video. Inténtalo de nuevo en un momento.
                </div>
              )}
            </div>
            {selected && (
              <div className="px-6 py-4">
                <p className="text-xs font-bold text-ink-meta">{stageLabel(selected.stage)} · Cápsula {selected.position}</p>
                <h2 className="mt-1 text-lg">{selected.title}</h2>
              </div>
            )}
          </Card>
        </div>
      )}

      {stages.map(({ stage, capsules: items }) => (
        <section key={stage} className="mt-8" aria-labelledby={`etapa-${stage}`}>
          <h2 id={`etapa-${stage}`} className="flex items-center gap-2 text-lg">
            <span aria-hidden className="block h-5 w-1 rounded-pill bg-brand-orange" />
            {stageLabel(stage)}
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((capsule) => {
              const image = poster(capsule);
              const active = selected?.id === capsule.id;
              const done = seen?.has(capsule.id) ?? false;
              return (
                <li key={capsule.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => void play(capsule)}
                    className={cn(
                      "group block w-full overflow-hidden rounded-lg border bg-surface text-left shadow-card transition-colors focus-visible:ring-2 focus-visible:ring-accent",
                      active ? "border-accent" : "border-line-soft/80 hover:border-accent",
                    )}
                  >
                    <span className="relative block aspect-video w-full bg-surface-secondary">
                      {image && (
                        // eslint-disable-next-line @next/next/no-img-element -- URL firmada y temporal de Supabase.
                        <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                      <span aria-hidden className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-white shadow-raised transition-transform group-hover:scale-105">
                          <PlayIcon className="h-6 w-6" />
                        </span>
                      </span>
                      {done && (
                        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-pill bg-success px-2 py-0.5 text-xs font-bold text-white">
                          <CheckIcon className="h-3.5 w-3.5" /> Vista
                        </span>
                      )}
                      {capsule.durationSeconds && (
                        <span className="absolute bottom-2 right-2 rounded-md bg-[#1E1E1E]/80 px-2 py-0.5 text-xs font-bold text-white">
                          {formatDuration(capsule.durationSeconds)}
                        </span>
                      )}
                    </span>
                    <span className="block px-4 py-3">
                      <span className="block text-xs text-ink-meta">Cápsula {capsule.position}{done ? " · vista" : ""}</span>
                      <span className="mt-0.5 block text-sm font-bold text-ink">{capsule.title}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
