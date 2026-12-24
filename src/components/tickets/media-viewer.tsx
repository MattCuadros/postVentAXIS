"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon, DownloadIcon } from "@/components/ui/icons";
import type { TicketMediaType } from "@/types/domain";

interface MediaViewerProps {
  src: string;
  type: TicketMediaType;
  label: string;
  onClose: () => void;
}

/** Popup para ver una foto o reproducir un video sin salir de la página. Se cierra con la X, Esc o el fondo. */
export function MediaViewer({ src, type, label, onClose }: MediaViewerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="m-auto max-h-[calc(100dvh-1rem)] w-fit max-w-[calc(100vw-1rem)] overflow-hidden rounded-lg bg-surface p-0 text-ink shadow-raised backdrop:bg-ink/80 animate-dialog-in"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="flex items-center justify-between gap-6 px-4 py-2">
        <p className="min-w-0 truncate text-sm font-bold">{label}</p>
        <div className="flex shrink-0 items-center gap-1">
          <a href={src} target="_blank" rel="noopener noreferrer" aria-label="Abrir el archivo original en otra pestaña" title="Abrir original" className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-secondary hover:text-ink">
            <DownloadIcon className="h-5 w-5" />
          </a>
          <button type="button" aria-label="Cerrar" className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-secondary hover:text-ink" onClick={onClose}>
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
      {failed ? (
        <p role="alert" className="max-w-sm px-4 pb-6 pt-2 text-sm text-ink-secondary">
          Este navegador no puede mostrar el archivo. Ábrelo con el botón de arriba para verlo en tu equipo.
        </p>
      ) : type === "VIDEO" ? (
        <video
          src={src}
          controls
          autoPlay
          playsInline
          aria-label={label}
          className="block max-h-[calc(100dvh-5rem)] min-h-48 w-auto min-w-[min(20rem,90vw)] max-w-full bg-ink"
          onError={() => setFailed(true)}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada o data URL, next/image no aplica
        <img src={src} alt={label} className="mx-auto block max-h-[calc(100dvh-5rem)] w-auto max-w-full" onError={() => setFailed(true)} />
      )}
    </dialog>
  );
}
