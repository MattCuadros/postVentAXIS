"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { detailEntry, type DetailSources } from "@/lib/ticket-detail-report";
import type { Ticket, Unit } from "@/types/domain";

const noop = () => () => {};
/** El navegador puede compartir archivos (teléfonos y algunos escritorios): ofrece «Compartir». */
function canShareFiles(): boolean {
  try {
    return typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([new Uint8Array([37])], "x.pdf", { type: "application/pdf" })] });
  } catch { return false; }
}

interface TicketCardPdfProps {
  ticket: Ticket;
  unit: Unit;
  category: string;
  crew: string;
  days: number;
  sources: DetailSources;
  /** "propietario" o "administrador", según el tipo de obra. */
  personLabel: string;
}

/**
 * Tarjeta PDF de un requerimiento (misma ficha del informe completo, con logo) para descargarla o
 * compartirla por correo o WhatsApp. Los datos del titular y responsables van solo si se marcan.
 */
export function TicketCardPdf({ ticket, unit, category, crew, days, sources, personLabel }: TicketCardPdfProps) {
  const [includeContact, setIncludeContact] = useState(false);
  const [busy, setBusy] = useState<"descargar" | "compartir" | null>(null);
  const canShare = useSyncExternalStore(noop, canShareFiles, () => false);
  const [error, setError] = useState("");
  const filename = `requerimiento-${ticket.folio}.pdf`;

  async function build(): Promise<File> {
    const [{ appendDetailPages }, { loadReportPhoto }] = await Promise.all([import("@/lib/ticket-detail-pdf"), import("@/data/report-photos")]);
    const entry = detailEntry({ ticket, unit, category, crew, days }, sources, { includeContact });
    const logo = await fetch("/brand/logo-axis-600.png").then((response) => response.ok ? response.arrayBuffer() : null).catch(() => null);
    const generated = new Intl.DateTimeFormat("es-CL", { dateStyle: "long", timeZone: "America/Santiago" }).format(new Date());
    const bytes = await appendDetailPages(null, [entry], loadReportPhoto, { title: `Requerimiento ${ticket.folio}`, subtitle: `${entry.project} · generado el ${generated}`, logo: logo ? new Uint8Array(logo) : undefined });
    return new File([Uint8Array.from(bytes).buffer], filename, { type: "application/pdf" });
  }

  async function download() {
    setBusy("descargar"); setError("");
    try {
      const file = await build();
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
    } catch { setError("No pudimos generar el PDF. Intenta de nuevo."); } finally { setBusy(null); }
  }

  async function share() {
    setBusy("compartir"); setError("");
    try {
      const file = await build();
      await navigator.share({ files: [file], title: `Requerimiento ${ticket.folio}`, text: `Requerimiento ${ticket.folio} · PostventAXIS` });
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setError("No se pudo compartir desde este equipo: descarga el PDF y adjúntalo.");
    } finally { setBusy(null); }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-secondary">Tarjeta en PDF con el detalle, la ubicación y las fotos del problema, para enviar por correo o WhatsApp.</p>
      <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={includeContact} onChange={(event) => setIncludeContact(event.target.checked)} className="h-4 w-4 accent-accent" />
        Incluir datos del {personLabel.toLocaleLowerCase("es")} y responsables
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy !== null} onClick={download}>{busy === "descargar" ? "Preparando…" : "Descargar PDF"}</Button>
        {canShare && <Button variant="secondary" disabled={busy !== null} onClick={share}>{busy === "compartir" ? "Preparando…" : "Compartir"}</Button>}
      </div>
      {includeContact && <p className="text-xs text-ink-meta">Lleva nombre, teléfono y correo: revisa a quién lo envías.</p>}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
