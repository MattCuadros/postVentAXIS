"use client";

import { useState } from "react";
import { loadDocumentFile } from "@/data/document-store";
import { downloadStorageFile } from "@/data/remote";
import { DOCUMENT_LABEL } from "@/lib/document-import/types";
import { formatLongDate } from "@/lib/format";
import type { TicketDocument } from "@/types/domain";

/** PDFs cargados para el ticket; el archivo se abre desde IndexedDB de este navegador. */
export function DocumentList({ documents }: { documents: TicketDocument[] }) {
  const [missing, setMissing] = useState<string | null>(null);

  async function open(document: TicketDocument) {
    setMissing(null);
    // En el navegador donde se cargó, o desde Supabase Storage si el requerimiento es real.
    const file = (await loadDocumentFile(document.id)) ?? (await downloadStorageFile(`documentos/${document.id}`));
    if (!file) {
      setMissing(document.id);
      return;
    }
    const url = URL.createObjectURL(file);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <ul className="flex flex-col divide-y divide-line-soft">
      {documents.map((document) => (
        <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="break-all text-sm font-bold text-ink">{document.fileName}</p>
            <p className="text-xs text-ink-meta">
              {DOCUMENT_LABEL[document.kind]} · {formatLongDate(document.uploadedAt)} · {Math.max(1, Math.round(document.size / 1024))} KB
            </p>
            {missing === document.id && (
              <p className="text-xs text-warning">El archivo no está disponible en este navegador (se cargó desde otro equipo).</p>
            )}
          </div>
          <button type="button" className="text-sm font-bold text-accent hover:underline" onClick={() => open(document)}>
            Abrir
          </button>
        </li>
      ))}
    </ul>
  );
}
