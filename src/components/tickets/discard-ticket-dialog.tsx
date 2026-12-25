"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Textarea } from "@/components/ui/textarea";
import { useDataApi } from "@/data/api";
import { remoteSyncMessage } from "@/data/remote";
import { useSession } from "@/data/session-context";
import { useQuery } from "@/data/use-query";
import { folioMatches, MAX_DISCARD_REASON, MIN_DISCARD_REASON } from "@/lib/discarded-tickets";
import { unitLabel } from "@/lib/format";
import type { Ticket } from "@/types/domain";

interface DiscardTicketDialogProps {
  /** Requerimiento abierto; sin él, se busca por el correlativo que escriba el Coordinador. */
  ticket?: Ticket;
  onClose: () => void;
  onDiscarded: (folio: string) => void;
}

/** Eliminar un requerimiento mal ingresado: correlativo y motivo, y después confirmar la decisión. */
export function DiscardTicketDialog({ ticket, onClose, onDiscarded }: DiscardTicketDialogProps) {
  const api = useDataApi();
  const { actorId } = useSession();
  const { data: tickets } = useQuery(api.getTickets);
  const { data: units } = useQuery(api.getUnits);
  const { data: projects } = useQuery(api.getProjects);
  const [folio, setFolio] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ folio?: string; reason?: string; save?: string }>({});
  const [target, setTarget] = useState<Ticket | null>(null);
  const [saving, setSaving] = useState(false);

  function handleContinue(event: FormEvent) {
    event.preventDefault();
    const found = ticket ? (folioMatches(folio, ticket.folio) ? ticket : undefined) : tickets?.find((item) => folioMatches(folio, item.folio));
    const next = {
      folio: found ? undefined : ticket ? `Escribe el correlativo tal como aparece: ${ticket.folio}.` : "No hay un requerimiento con ese correlativo.",
      reason: reason.trim().length >= MIN_DISCARD_REASON ? undefined : `Escribe el motivo (al menos ${MIN_DISCARD_REASON} caracteres).`,
    };
    setErrors(next);
    if (found && !next.reason) setTarget(found);
  }

  async function handleConfirm() {
    if (!target || !actorId) return;
    setSaving(true);
    setErrors({});
    try {
      await api.discardTicket(target.id, folio, reason, actorId);
      onDiscarded(target.folio);
    } catch (caught) {
      setErrors({ save: remoteSyncMessage(caught) ?? "No pudimos eliminar el requerimiento. Inténtalo de nuevo." });
      setSaving(false);
    }
  }

  const unit = units?.find((item) => item.id === target?.unitId);
  const project = projects?.find((item) => item.id === unit?.projectId);

  return (
    <Dialog open onClose={onClose} title={target ? `¿Eliminar ${target.folio}?` : "Eliminar requerimiento mal ingresado"}>
      {target ? (
        <div className="flex flex-col gap-4 text-sm">
          <div className="rounded-md bg-surface-secondary p-3">
            {project && unit && <p className="font-bold text-ink">{project.name} · {unitLabel(unit)}</p>}
            <p className="mt-1 line-clamp-3 text-ink-secondary">{target.description}</p>
            <p className="mt-2 text-ink"><span className="font-bold">Motivo:</span> {reason.trim()}</p>
          </div>
          <p className="text-ink-secondary">
            Nadie más lo verá, tampoco el propietario, y no sumará en indicadores ni estadísticas. Queda en «Mal ingresados», desde donde puedes restaurarlo.
          </p>
          {errors.save && <Notice tone="danger">{errors.save}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={saving} onClick={() => setTarget(null)}>Volver</Button>
            <Button variant="danger" disabled={saving} onClick={() => void handleConfirm()}>{saving ? "Eliminando…" : "Sí, eliminar"}</Button>
          </div>
        </div>
      ) : (
        <form className="flex flex-col gap-4" noValidate onSubmit={handleContinue}>
          <Input
            label="Correlativo del requerimiento"
            name="discard-folio"
            autoComplete="off"
            placeholder={ticket?.folio ?? "Ej.: MIR-0012-C"}
            value={folio}
            error={errors.folio}
            onChange={(event) => setFolio(event.target.value)}
          />
          <Textarea
            label="Motivo"
            name="discard-reason"
            placeholder="Ej.: duplicado, obra o unidad equivocada"
            maxLength={MAX_DISCARD_REASON}
            value={reason}
            error={errors.reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={!ticket && tickets === undefined}>Continuar</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
