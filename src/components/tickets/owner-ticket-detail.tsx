"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { DocumentList } from "@/components/tickets/document-list";
import { MediaThumb } from "@/components/tickets/media-thumb";
import { TransitionActions } from "@/components/tickets/transition-actions";
import { BottomBar } from "@/components/ui/bottom-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { StatusTimeline } from "@/components/ui/status-timeline";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { useDataApi } from "@/data/api";
import { useSession } from "@/data/session-context";
import { useQuery } from "@/data/use-query";
import { formatDateAndTime, formatLongDate, todayIso, unitLabel } from "@/lib/format";
import { OWNER_STATUS_LABEL, type Transition } from "@/lib/ticket-status";
import { canSignForUnit, capacityOf, hasAccessToUnit } from "@/lib/unit-access";
import type { Ticket } from "@/types/domain";
import { ExampleBadge } from "@/components/ui/example-badge";
import { useExampleData } from "@/data/use-example-data";

const DONE_MESSAGE: Partial<Record<Ticket["status"], string>> = {
  CERRADO: "¡Gracias! Registramos tu conformidad y cerramos el requerimiento.",
  PROGRAMADO: "Registramos tu observación. El Jefe PostVenta coordinará un nuevo trabajo contigo.",
};

const COMMENT_COPY = {
  PROGRAMADO: {
    title: "¿Qué quedó pendiente?",
    hint: "Describe qué no quedó bien para que el equipo lo corrija en la próxima visita.",
  },
};

interface OwnerTicketDetailProps {
  ticketId: string;
  justCreated: boolean;
}

export function OwnerTicketDetail({ ticketId, justCreated }: OwnerTicketDetailProps) {
  const { isExampleTicket } = useExampleData();
  const { user, actorId } = useSession();
  const api = useDataApi();
  const [notice, setNotice] = useState<string | null>(
    justCreated ? "Recibimos tu requerimiento. Te avisaremos cada avance." : null,
  );

  const { data: ticket, loading } = useQuery(useCallback(() => api.getTicket(ticketId), [api, ticketId]));
  const { data: history } = useQuery(useCallback(() => api.getTicketHistory(ticketId), [api, ticketId]));
  const { data: units } = useQuery(api.getUnits);
  const { data: projects } = useQuery(api.getProjects);
  const { data: categories } = useQuery(api.getCategories);
  const { data: crews } = useQuery(api.getCrews);
  const { data: responsibles } = useQuery(api.getUnitResponsibles);

  const unit = units?.find((item) => item.id === ticket?.unitId);

  if (user === null || (ticket === undefined && loading) || units === undefined || responsibles === undefined) {
    return <ContentSkeleton label="Cargando requerimiento…" />;
  }

  // El propietario y sus responsables ven los tickets de esa vivienda; nadie más.
  if (ticket === undefined || unit === undefined || !hasAccessToUnit(user, unit, responsibles, units)) {
    return (
      <div className="rounded-lg border border-line-soft bg-surface p-6 text-center shadow-card">
        <p className="font-bold text-ink">No encontramos este requerimiento</p>
        <Link href="/propietario" className="mt-3 inline-block text-sm font-bold text-accent hover:underline">
          Volver a mis requerimientos
        </Link>
      </div>
    );
  }

  const project = projects?.find((item) => item.id === unit.projectId);
  const category = categories?.find((item) => item.id === ticket.categoryId);
  const crew = crews?.find((item) => item.id === ticket.crewId);
  // Solo se aclara la calidad cuando no es el titular: la mayoría de las veces no aporta nada nuevo.
  const capacity = capacityOf(user, unit, responsibles, units);
  // Los demás documentos (correos, órdenes, actas) son internos.
  const workDocuments = ticket.documents.filter((document) => document.kind === "RESPALDO_TRABAJO");
  const meta = [category?.name, ticket.room, unitLabel(unit), capacity !== "Titular" ? capacity : null, `Ingresado el ${formatLongDate(ticket.createdAt)}`]
    .filter(Boolean)
    .join(" · ");

  function handleDone(transition: Transition) {
    setNotice(DONE_MESSAGE[transition.to] ?? "Listo, registramos tu respuesta.");
  }

  return (
    <>
      <header className="-mx-4 -mt-6 flex items-center gap-3 border-b border-line-soft bg-surface px-4 py-4 sm:-mx-6 sm:px-6">
        <Link href="/propietario" aria-label="Volver a mis requerimientos" className="flex h-9 w-9 items-center justify-center rounded-md text-accent hover:bg-accent-soft">
          <ChevronLeftIcon />
        </Link>
        <p className="font-bold text-ink">{ticket.folio}</p>
        {isExampleTicket(ticket) && <ExampleBadge />}
      </header>

      {notice && (
        <Notice tone="success" onDismiss={() => setNotice(null)} className="mt-5">{notice}</Notice>
      )}

      <section className="pt-6">
        <StatusBadge status={ticket.status} label={OWNER_STATUS_LABEL[ticket.status]} />
        <h1 className="mt-3 text-xl">{ticket.description}</h1>
        <p className="mt-2 text-sm text-ink-secondary">{meta}</p>
        {project && <p className="text-sm text-ink-secondary">{project.name}</p>}

        <ScheduleInfo ticket={ticket} crewName={crew?.name} />

        {ticket.media.length > 0 && (
          <div className="mt-5 flex gap-3 overflow-x-auto">
            {ticket.media.map((item, index) => (
              <MediaThumb
                key={item.id}
                url={item.url}
                type={item.type}
                durationSeconds={item.durationSeconds}
                label={`${item.type === "VIDEO" ? "Video" : "Foto"} ${index + 1} del requerimiento`}
                linked
              />
            ))}
          </div>
        )}

        {workDocuments.length > 0 && (
          <div className="mt-5">
            <h2 className="mb-2 text-base">Documentos del trabajo</h2>
            <DocumentList documents={workDocuments} />
          </div>
        )}

        <hr className="my-6 border-line-soft" />

        <h2 className="sr-only">Avance</h2>
        <StatusTimeline status={ticket.status} history={history ?? []} labels={OWNER_STATUS_LABEL} />
      </section>

      {ticket.status === "EN_RECEPCION" && canSignForUnit(user, unit, responsibles, units) ? (
        <BottomBar>
          <TransitionActions
            ticket={ticket}
            role="PROPIETARIO"
            userId={actorId ?? user.id}
            onDone={handleDone}
            commentCopy={COMMENT_COPY}
          />
        </BottomBar>
      ) : ticket.status === "EN_RECEPCION" ? (
        <BottomBar>
          <p className="text-center text-sm text-ink-secondary">
            Esperando que {unit.ownerId ? "el titular u otro responsable con permiso" : "un responsable con permiso"} confirme la conformidad.
          </p>
        </BottomBar>
      ) : (
        <div className="pb-8" />
      )}
    </>
  );
}

/** Fecha (YYYY-MM-DD) de hoy o futura: una fecha pasada ya no sirve de aviso (ej. tras "No estoy conforme"). */
function isUpcoming(date: string): boolean {
  return date.slice(0, 10) >= todayIso();
}

function ScheduleInfo({ ticket, crewName }: { ticket: Ticket; crewName?: string }) {
  const lines: string[] = [];
  if (ticket.status === "EN_REVISION" && ticket.visitDate && isUpcoming(ticket.visitDate)) {
    lines.push(`Visita inspectiva: ${formatDateAndTime(ticket.visitDate, ticket.visitTime)}`);
  }
  if ((ticket.status === "PROGRAMADO" || ticket.status === "EN_EJECUCION") && ticket.scheduledDate && isUpcoming(ticket.scheduledDate)) {
    lines.push(`Trabajo programado para el ${formatDateAndTime(ticket.scheduledDate, ticket.scheduledTime)}`);
  }
  if (crewName && ticket.status !== "CERRADO") lines.push(`Equipo: ${crewName}`);

  if (lines.length === 0) return null;

  return (
    <div className="mt-5 rounded-md bg-accent-soft p-4 text-sm text-ink">
      {lines.map((line) => <p key={line}>{line}</p>)}
    </div>
  );
}
