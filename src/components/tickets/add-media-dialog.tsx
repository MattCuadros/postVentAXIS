"use client";

import { useState } from "react";
import { MediaPicker, type PickedMedia } from "@/components/tickets/media-picker";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { useDataApi } from "@/data/api";
import { discardTicketMedia } from "@/data/media-upload";
import { remoteSyncMessage } from "@/data/remote";
import { useSession } from "@/data/session-context";

/** Suma fotos o videos del problema a un requerimiento ya ingresado (personal Axis). */
export function AddMediaDialog({ ticketId, onClose, onAdded }: { ticketId: string; onClose: () => void; onAdded: () => void }) {
  const api = useDataApi();
  const { actorId } = useSession();
  const [media, setMedia] = useState<PickedMedia[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function handleClose() {
    if (saving) return;
    media.forEach((item) => void discardTicketMedia(item.url));
    onClose();
  }

  async function handleSave() {
    if (!actorId || media.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const createdAt = new Date().toISOString();
      await api.addTicketMedia(ticketId, actorId, media.map((item) => ({ ...item, stage: "PROBLEMA", uploadedById: actorId, createdAt })));
      onAdded();
    } catch (caught) {
      setError(remoteSyncMessage(caught) ?? "No pudimos guardar los archivos. Inténtalo de nuevo.");
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={handleClose} title="Agregar fotos o video">
      <MediaPicker items={media} max={5} onAdd={(items) => setMedia((current) => [...current, ...items])} onRemove={(id) => setMedia((current) => current.filter((item) => item.id !== id))} />
      <p className="mt-3 text-sm text-ink-secondary">Quedan en «Problema reportado» y también los ve el propietario.</p>
      {error && <Notice tone="danger" className="mt-4">{error}</Notice>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={saving} onClick={handleClose}>Cancelar</Button>
        <Button disabled={saving || media.length === 0} onClick={() => void handleSave()}>{saving ? "Guardando…" : "Guardar"}</Button>
      </div>
    </Dialog>
  );
}
