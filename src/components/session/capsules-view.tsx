"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { PlayIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { listCapsules, posterUrls, videoUrl } from "@/data/capsules";
import { useSession } from "@/data/session-context";
import { capsulesFor, formatDuration, groupByStage, stageLabel, type TrainingCapsule } from "@/lib/capsules";
import { cn } from "@/lib/cn";

type LoadState = { status: "cargando" } | { status: "sin-sesion" } | { status: "error" } | { status: "lista"; capsules: TrainingCapsule[] };

/**
 * Sección «Capacitación»: las cápsulas de Sixa del perfil con que se mira la pantalla. El video se
 * reproduce aquí mismo con el reproductor del navegador y su URL temporal se pide recién al
 * apretar una cápsula, así la página no descarga videos que nadie va a ver.
 */
export function CapsulesView() {
  const { user } = useSession();
  const [load, setLoad] = useState<LoadState>({ status: "cargando" });
  const [posters, setPosters] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<TrainingCapsule | null>(null);
  const [video, setVideo] = useState<{ id: string; url: string | null } | null>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void listCapsules().then(async (result) => {
      if (cancelled) return;
      if (result.status !== "ok") return setLoad(result);
      setLoad({ status: "lista", capsules: result.capsules });
      const urls = await posterUrls(result.capsules.flatMap((capsule) => (capsule.posterPath ? [capsule.posterPath] : [])));
      if (!cancelled) setPosters(urls);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (selected) playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);

  const visible = useMemo(() => (load.status === "lista" && user ? capsulesFor(load.capsules, user.role) : []), [load, user]);
  const stages = useMemo(() => groupByStage(visible), [visible]);

  async function play(capsule: TrainingCapsule) {
    setSelected(capsule);
    setVideo(null);
    const url = await videoUrl(capsule.videoPath);
    setVideo({ id: capsule.id, url });
  }

  return (
    <div>
      <PageHeader title="Capacitación" subtitle="Cápsulas de 1 a 2 minutos, grabadas con Sixa, para aprender cada parte de tu perfil." />

      {load.status === "cargando" && <ContentSkeleton label="Cargando cápsulas…" lines={4} />}
      {load.status === "sin-sesion" && (
        <Notice className="mt-6">Las cápsulas se ven al ingresar con tu cuenta de Google. Las sesiones de ejemplo no tienen videos.</Notice>
      )}
      {load.status === "error" && (
        <Notice tone="danger" className="mt-6">No pudimos cargar las cápsulas. Revisa tu conexión y vuelve a abrir esta página.</Notice>
      )}
      {load.status === "lista" && visible.length === 0 && (
        <Notice className="mt-6">Todavía no hay cápsulas para tu perfil.</Notice>
      )}

      {selected && (
        <div ref={playerRef} className="mt-6 scroll-mt-6">
          <Card className="p-0 overflow-hidden">
            <div className="aspect-video w-full bg-[#1E1E1E]">
              {video?.id === selected.id && video.url ? (
                <video
                  key={video.url}
                  className="h-full w-full"
                  src={video.url}
                  poster={selected.posterPath ? posters[selected.posterPath] : undefined}
                  controls
                  autoPlay
                  playsInline
                  preload="none"
                  controlsList="nodownload"
                  aria-label={`Cápsula: ${selected.title}`}
                />
              ) : (
                <div role="status" className="flex h-full w-full items-center justify-center text-sm text-white">
                  {video?.id === selected.id ? "No pudimos abrir este video. Inténtalo de nuevo en un momento." : "Abriendo el video…"}
                </div>
              )}
            </div>
            <div className="px-6 py-4">
              <p className="text-xs font-bold text-ink-meta">{stageLabel(selected.stage)} · Cápsula {selected.position}</p>
              <h2 className="mt-1 text-lg">{selected.title}</h2>
            </div>
          </Card>
        </div>
      )}

      {stages.map(({ stage, capsules }) => (
        <section key={stage} className="mt-8" aria-labelledby={`etapa-${stage}`}>
          <h2 id={`etapa-${stage}`} className="flex items-center gap-2 text-lg">
            <span aria-hidden className="block h-5 w-1 rounded-pill bg-brand-orange" />
            {stageLabel(stage)}
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {capsules.map((capsule) => {
              const poster = capsule.posterPath ? posters[capsule.posterPath] : undefined;
              const active = selected?.id === capsule.id;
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
                      {poster && (
                        // eslint-disable-next-line @next/next/no-img-element -- URL firmada y temporal de Supabase.
                        <img src={poster} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                      <span aria-hidden className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-white shadow-raised transition-transform group-hover:scale-105">
                          <PlayIcon className="h-6 w-6" />
                        </span>
                      </span>
                      {capsule.durationSeconds && (
                        <span className="absolute bottom-2 right-2 rounded-md bg-[#1E1E1E]/80 px-2 py-0.5 text-xs font-bold text-white">
                          {formatDuration(capsule.durationSeconds)}
                        </span>
                      )}
                    </span>
                    <span className="block px-4 py-3">
                      <span className="block text-xs text-ink-meta">Cápsula {capsule.position}</span>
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
