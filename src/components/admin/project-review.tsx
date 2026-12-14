"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useDataApi } from "@/data/api";
import { remoteSyncMessage } from "@/data/remote";
import { useSession } from "@/data/session-context";
import { useQuery } from "@/data/use-query";
import { canReviewProject } from "@/lib/project-approval";
import type { Project } from "@/types/domain";

/**
 * Validación de una obra creada por un Jefe PostVenta. El Coordinador la aprueba o la rechaza con
 * un motivo (antes puede corregir sus datos con «Editar obra»); el Jefe PostVenta ve el estado y,
 * si fue rechazada, el motivo y la opción de corregirla y reenviarla.
 */
export function ProjectReview({ project, onEdit, onDone }: { project: Project; onEdit: () => void; onDone: (message: string) => void }) {
  const api = useDataApi();
  const { realUser } = useSession();
  const { data: users } = useQuery(api.getUsers);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!project.approvalStatus) return null;
  const reviewer = canReviewProject(realUser);
  const requester = users?.find((user) => user.id === project.requestedById);
  const pending = project.approvalStatus === "PENDIENTE";

  async function decide(approve: boolean) {
    if (!approve && reason.trim().length < 5) {
      setError("Escribe el motivo del rechazo (al menos 5 caracteres): lo verá quien creó la obra.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.reviewProject(project.id, approve ? { approve: true } : { approve: false, reason });
      setRejecting(false);
      setReason("");
      onDone(approve ? `Obra "${project.name}" aprobada: ya puede recibir requerimientos.` : `Obra "${project.name}" rechazada. ${requester?.name ?? "Quien la creó"} verá el motivo.`);
    } catch (caught) {
      setError(remoteSyncMessage(caught) ?? "No pudimos guardar la validación. Inténtalo nuevamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-label="Validación de la obra"
      className={`mt-5 rounded-lg border p-5 shadow-card ${pending ? "border-warning/40 bg-warning/5" : "border-danger/40 bg-danger/5"}`}
    >
      <p className={`font-bold ${pending ? "text-warning" : "text-danger"}`}>
        {pending ? "Obra pendiente de validación del Coordinador" : "Obra rechazada por el Coordinador"}
      </p>
      <p className="mt-1 text-sm text-ink">
        {requester ? <>La creó {requester.name}. </> : null}
        Mientras no esté aprobada se le pueden cargar unidades y propietarios, pero no recibe requerimientos y sus propietarios aún no la ven.
      </p>
      {!pending && project.rejectionReason && (
        <p className="mt-2 text-sm text-ink"><span className="font-bold">Motivo:</span> {project.rejectionReason}</p>
      )}

      {reviewer ? (
        <div className="mt-4 flex flex-col gap-3">
          {rejecting ? (
            <>
              <Textarea label="Motivo del rechazo" name="rechazo-obra" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} />
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={saving} onClick={() => { setRejecting(false); setError(null); }}>Cancelar</Button>
                <Button variant="danger" disabled={saving} onClick={() => void decide(false)}>{saving ? "Guardando…" : "Rechazar obra"}</Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button disabled={saving} onClick={() => void decide(true)}>{saving ? "Guardando…" : "Aprobar obra"}</Button>
              <Button variant="secondary" disabled={saving} onClick={onEdit}>Corregir datos</Button>
              {pending && <Button variant="secondary" disabled={saving} onClick={() => setRejecting(true)}>Rechazar</Button>}
            </div>
          )}
        </div>
      ) : (
        !pending && (
          <div className="mt-4">
            <Button onClick={onEdit}>Corregir y reenviar</Button>
          </div>
        )
      )}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}
