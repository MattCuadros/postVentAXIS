"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { DiscardTicketDialog } from "@/components/tickets/discard-ticket-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { useDataApi } from "@/data/api";
import { remoteSyncMessage } from "@/data/remote";
import { useSession } from "@/data/session-context";
import { useQuery } from "@/data/use-query";
import type { DiscardedTicket } from "@/lib/discarded-tickets";
import { formatLongDate, unitLabel } from "@/lib/format";

/** Requerimientos que el Coordinador eliminó por estar mal ingresados. No suman en ninguna parte. */
export function DiscardedTicketsView() {
  const api = useDataApi();
  const { actorId } = useSession();
  const deleted = useSearchParams().get("eliminado");
  // null: no se pudo leer (distinto de una lista vacía).
  const { data: items } = useQuery(useCallback(() => api.getDiscardedTickets().catch(() => null), [api]));
  const { data: units } = useQuery(api.getUnits);
  const { data: projects } = useQuery(api.getProjects);
  const { data: categories } = useQuery(api.getCategories);
  const { data: users } = useQuery(api.getUsers);
  const [notice, setNotice] = useState<string | null>(deleted ? `${deleted} se eliminó del registro.` : null);
  const [adding, setAdding] = useState(false);
  const [restoring, setRestoring] = useState<DiscardedTicket | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function handleRestore() {
    if (!restoring || !actorId) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.restoreTicket(restoring.id, actorId);
      setNotice(`${restoring.folio} volvió al registro de requerimientos.`);
      setRestoring(null);
    } catch (caught) {
      setSaveError(remoteSyncMessage(caught) ?? "No pudimos restaurar el requerimiento. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pb-8">
      <PageHeader
        title="Mal ingresados"
        subtitle="Requerimientos eliminados del registro. No aparecen en las obras ni suman en indicadores y estadísticas."
        actions={<Button variant="danger" onClick={() => setAdding(true)}>Eliminar un requerimiento</Button>}
      />
      {notice && <Notice tone="success" className="mt-5" onDismiss={() => setNotice(null)}>{notice}</Notice>}

      {items === null ? (
        <Notice tone="danger" className="mt-6">No pudimos leer los requerimientos mal ingresados. Vuelve a cargar la página.</Notice>
      ) : !items || !units || !projects || !categories || !users ? (
        <ContentSkeleton label="Cargando mal ingresados…" lines={3} />
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-lg border border-line-soft bg-surface p-8 text-center shadow-card">
          <p className="font-bold text-ink">No hay requerimientos mal ingresados</p>
          <p className="mt-1 text-sm text-ink-secondary">Los que elimines quedarán aquí, por si necesitas restaurarlos.</p>
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {items.map((item) => {
            const unit = units.find((candidate) => candidate.id === item.unitId);
            const project = projects.find((candidate) => candidate.id === unit?.projectId);
            const category = categories.find((candidate) => candidate.id === item.categoryId);
            const author = users.find((candidate) => candidate.id === item.discarded.byId);
            return (
              <li key={item.id} className="flex flex-col gap-4 rounded-lg border border-line-soft bg-surface p-5 shadow-card sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 text-sm">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-base">{item.folio}</h2>
                    <span className="rounded-sm bg-danger/5 px-3 py-1 text-xs font-semibold text-danger">Mal ingresado</span>
                  </div>
                  <p className="mt-1 font-bold text-ink">{[project?.name, unit && unitLabel(unit)].filter(Boolean).join(" · ") || "—"}</p>
                  <p className="text-ink-secondary">{[category?.name, `Ingresado el ${formatLongDate(item.createdAt)}`].filter(Boolean).join(" · ")}</p>
                  <p className="mt-2 max-w-[75ch] whitespace-pre-line text-ink">{item.description}</p>
                  <p className="mt-2 text-ink"><span className="font-bold">Motivo:</span> {item.discarded.reason}</p>
                  <p className="mt-1 text-xs text-ink-meta">Eliminado el {formatLongDate(item.discarded.at)}{author ? ` por ${author.name}` : ""}</p>
                </div>
                <Button variant="secondary" className="shrink-0" aria-label={`Restaurar ${item.folio}`} onClick={() => { setSaveError(null); setRestoring(item); }}>
                  Restaurar
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {adding && (
        <DiscardTicketDialog
          onClose={() => setAdding(false)}
          onDiscarded={(folio) => {
            setAdding(false);
            setNotice(`${folio} se eliminó del registro.`);
          }}
        />
      )}
      {restoring && (
        <Dialog open onClose={() => setRestoring(null)} title={`¿Restaurar ${restoring.folio}?`}>
          <p className="text-sm text-ink-secondary">Volverá a la bandeja en el mismo estado que tenía, y sumará de nuevo en indicadores y estadísticas.</p>
          {saveError && <Notice tone="danger" className="mt-4">{saveError}</Notice>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={saving} onClick={() => setRestoring(null)}>Cancelar</Button>
            <Button disabled={saving} onClick={() => void handleRestore()}>{saving ? "Restaurando…" : "Sí, restaurar"}</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
