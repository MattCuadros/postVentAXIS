"use client";

import { RepresentativeContact } from "@/components/admin/project-representative";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { UnitResponsibles } from "@/components/admin/unit-responsibles";
import { DiscardTicketDialog } from "@/components/tickets/discard-ticket-dialog";
import { AddMediaDialog } from "@/components/tickets/add-media-dialog";
import { AssignOwnerDialog } from "@/components/tickets/assign-owner-dialog";
import { MediaThumb } from "@/components/tickets/media-thumb";
import { StaffActions } from "@/components/tickets/staff-actions";
import { TicketHistory } from "@/components/tickets/ticket-history";
import { TicketCardPdf } from "@/components/tickets/ticket-card-pdf";
import { Button } from "@/components/ui/button";
import { AlertIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useDataApi } from "@/data/api";
import { loadDocumentFile } from "@/data/document-store";
import { downloadStorageFile } from "@/data/remote";
import { useSession } from "@/data/session-context";
import { useQuery } from "@/data/use-query";
import { daysOpen, formatDateAndTime, formatLongDate, unitLabel } from "@/lib/format";
import { mapsUrl } from "@/lib/geo";
import { canDiscardTickets } from "@/lib/discarded-tickets";
import { DOCUMENT_LABEL } from "@/lib/document-import/types";
import { STATUS_LABEL, type Transition } from "@/lib/ticket-status";
import { isCommonArea, someoneCanSign } from "@/lib/unit-access";
import { ownerLabel } from "@/lib/project-types";
import type { Ticket, TicketDocument, TicketMedia, TicketMediaStage, TicketStatusHistory } from "@/types/domain";
import { ExampleBadge } from "@/components/ui/example-badge";
import { useExampleData } from "@/data/use-example-data";

function doneMessage(status: Ticket["status"], person: string): string | undefined {
  const lower = person.toLocaleLowerCase("es");
  const messages: Partial<Record<Ticket["status"], string>> = {
    EN_REVISION: "Revisión iniciada; coordina y registra la visita inspectiva.",
    ASIGNADO: `Equipo asignado. El ${lower} ya lo ve en su teléfono.`,
    VISITA_INSPECTIVA: "Visita registrada con tu diagnóstico.",
    PROGRAMADO: `Trabajo programado. El ${lower} verá la fecha.`,
    EN_EJECUCION: "Trabajo en ejecución.",
    EN_RECEPCION: `Le pedimos al ${lower} que confirme su conformidad.`,
    NO_PROCEDE: `Marcado como no procede. El ${lower} verá el motivo.`,
  };
  return messages[status];
}

/** Si el propietario rechazó la recepción, su comentario más reciente. */
function ownerRejection(history: TicketStatusHistory[]): TicketStatusHistory | undefined {
  const last = history.at(-1);
  return last?.from === "EN_RECEPCION" && last.to === "PROGRAMADO" ? last : undefined;
}

interface StaffTicketDetailProps {
  ticketId: string;
  /** Vuelta a la bandeja del rol, ej. "/encargado". */
  backHref: string;
}

export function StaffTicketDetail({ ticketId, backHref }: StaffTicketDetailProps) {
  const { isExampleTicket } = useExampleData();
  const { user } = useSession();
  const api = useDataApi();
  const [notice, setNotice] = useState<string | null>(null);
  const [assigningOwner, setAssigningOwner] = useState(false);
  const [addingMedia, setAddingMedia] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const router = useRouter();

  const { data: ticket, loading } = useQuery(useCallback(() => api.getTicket(ticketId), [api, ticketId]));
  const { data: history } = useQuery(useCallback(() => api.getTicketHistory(ticketId), [api, ticketId]));
  const { data: units } = useQuery(api.getUnits);
  const { data: projects } = useQuery(api.getProjects);
  const { data: categories } = useQuery(api.getCategories);
  const { data: crews } = useQuery(api.getCrews);
  const { data: users } = useQuery(api.getUsers);
  const { data: zones } = useQuery(api.getZones);
  const { data: responsibles } = useQuery(api.getUnitResponsibles);

  const unit = units?.find((item) => item.id === ticket?.unitId);
  const project = projects?.find((item) => item.id === unit?.projectId);

  if (user === null || (ticket === undefined && loading) || units === undefined || projects === undefined) {
    return <ContentSkeleton label="Cargando requerimiento…" />;
  }

  // El encargado solo accede a tickets de obras en sus zonas; Coordinador y Gerente, a todos.
  const readOnly = user.role === "GERENTE";
  // El Supervisor atiende el requerimiento, pero no registra propietarios (ni crea usuarios).
  const canAssignOwner = !readOnly && user.role !== "SUPERVISOR";
  const allowed = user.role === "ADMIN" || readOnly || (project !== undefined && user.zoneIds.includes(project.zoneId));
  if (ticket === undefined || unit === undefined || project === undefined || !allowed) {
    return (
      <div className="mx-auto mt-6 w-full max-w-lg rounded-lg border border-line-soft bg-surface p-6 text-center shadow-card">
        <p className="font-bold text-ink">No encontramos este requerimiento en tus zonas</p>
        <Link href={backHref} className="mt-3 inline-block text-sm font-bold text-accent hover:underline">
          Volver a la bandeja
        </Link>
      </div>
    );
  }

  const owner = users?.find((item) => item.id === unit.ownerId);
  const category = categories?.find((item) => item.id === ticket.categoryId);
  const crew = crews?.find((item) => item.id === ticket.crewId);
  const zone = zones?.find((item) => item.id === project.zoneId);
  const rejection = history ? ownerRejection(history) : undefined;
  const days = daysOpen(ticket);
  const person = ownerLabel(project.type);
  const personLower = person.toLocaleLowerCase("es");

  function handleDone(transition: Transition) {
    setNotice(doneMessage(transition.to, person) ?? "Cambio guardado.");
  }

  function handleSpecialCase() {
    setNotice("Registrado como caso especial. El flujo continúa normalmente.");
  }

  return (
    <div className="pb-8">
      <PageHeader
        back={{ href: backHref, label: "Bandeja" }}
        title={ticket.folio}
        aside={
          <>
            <StatusBadge status={ticket.status} />
            {isExampleTicket(ticket) && <ExampleBadge />}
            {ticket.specialCase && (
              <span className="inline-flex items-center rounded-sm bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                Caso especial
              </span>
            )}
            <span className="text-sm text-ink-meta">
              {days} {days === 1 ? "día" : "días"} {ticket.status === "CERRADO" || ticket.status === "NO_PROCEDE" ? "en total" : "abierto"}
            </span>
            {/* De qué unidad viene: se ve sin bajar al panel de la vivienda. */}
            <span data-testid="ticket-unit" className="inline-flex items-center rounded-sm border border-line-soft bg-surface px-3 py-1 text-sm">
              <span className="font-bold text-ink">{unitLabel(unit)}</span>
              <span className="text-ink-secondary">&nbsp;· {project.name}</span>
            </span>
          </>
        }
      />

      {notice && (
        <Notice tone="success" className="mt-5" onDismiss={() => setNotice(null)}>{notice}</Notice>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Columna lateral primero en móvil: lo que hay que hacer y a quién llamar. */}
        <aside className="flex flex-col gap-4 lg:order-2">
          <Panel title="Próximo paso">
            {rejection && (
              <div className="mb-4 rounded-md bg-brand-orange-soft p-3 text-sm">
                <p className="flex items-center gap-2 font-bold text-brand-orange-ink"><AlertIcon className="h-4 w-4" />El {personLower} no quedó conforme</p>
                {rejection.comment && <p className="mt-1 text-ink-secondary">{rejection.comment}</p>}
              </div>
            )}
            <NextStepInfo ticket={ticket} person={person} />
            {readOnly ? (
              <p className="mt-4 text-xs text-ink-meta">Vista de solo lectura: los cambios los registra el Jefe PostVenta de la zona o el Coordinador.</p>
            ) : (
            <div className="mt-4">
              <StaffActions
                ticket={ticket}
                role={user.role}
                userId={user.id}
                zoneId={project.zoneId}
                projectId={project.id}
                personLabel={person}
                onDone={handleDone}
                onSpecialCase={handleSpecialCase}
                onVisitScheduled={setNotice}
                transitionBlock={
                  responsibles && !someoneCanSign(unit, responsibles, units)
                    ? isCommonArea(unit)
                      ? {
                          to: "EN_RECEPCION",
                          message: "Espacio común: asigna en la obra un administrador del recinto o presidente del comité con permiso de firma para solicitar la recepción.",
                        }
                      : canAssignOwner
                        ? {
                            to: "EN_RECEPCION",
                            message: "Agrega un titular o un responsable con permiso de firma para solicitar la recepción.",
                            actionLabel: `Asignar ${personLower}`,
                            onAction: () => setAssigningOwner(true),
                          }
                        : {
                            to: "EN_RECEPCION",
                            message: "La unidad no tiene titular ni responsable con permiso de firma: pide al Jefe PostVenta que lo registre para solicitar la recepción.",
                          }
                    : undefined
                }
              />
            </div>
            )}
          </Panel>

          <Panel title="Tarjeta del requerimiento">
            <TicketCardPdf
              ticket={ticket}
              unit={unit}
              category={category?.name ?? "Sin origen"}
              crew={crew?.name ?? ""}
              days={days}
              personLabel={person}
              sources={{ history: history ?? [], users: users ?? [], projects, units, responsibles: responsibles ?? [] }}
            />
          </Panel>

          {!isCommonArea(unit) && (
          <Panel title={person}>
            {owner ? (
              <dl className="flex flex-col gap-1 text-sm">
                <dt className="sr-only">Nombre</dt>
                <dd className="font-bold text-ink">{owner.name}</dd>
                <dt className="sr-only">Teléfono</dt>
                <dd><a href={`tel:${owner.phone.replace(/\s/g, "")}`} className="text-accent hover:underline">{owner.phone}</a></dd>
                <dt className="sr-only">Correo</dt>
                <dd><a href={`mailto:${owner.email}`} className="break-all text-accent hover:underline">{owner.email}</a></dd>
              </dl>
            ) : (
              <>
                <p className="text-sm text-ink-secondary">Sin {personLower}.</p>
                {canAssignOwner && <button type="button" className="mt-2 text-sm font-bold text-accent hover:underline" onClick={() => setAssigningOwner(true)}>
                  Asignar {personLower}
                </button>}
              </>
            )}
          </Panel>
          )}

          <Panel title="Responsables">
            <UnitResponsibles unit={unit} actingUser={user} />
          </Panel>

          <Panel title={isCommonArea(unit) ? "Espacio común" : "Vivienda"}>
            <p className="text-sm font-bold text-ink">{unitLabel(unit)} · {project.name}</p>
            <p className="text-sm text-ink-secondary">{unit.address ? `${unit.address}, ${project.commune} (dirección propia)` : `${project.address}, ${project.commune}`}</p>
            {zone && <p className="text-sm text-ink-secondary">{zone.name}</p>}
            <div className="mt-2 space-y-1 text-xs">
              <p><span className="text-ink-secondary">Fecha Recepción Provisoria:</span> <span className={unit.provisionalDeliveryDate ? "text-ink" : "text-ink-meta"}>{unit.provisionalDeliveryDate ? formatLongDate(unit.provisionalDeliveryDate) : "Pendiente"}</span></p>
              <p><span className="text-ink-secondary">Fecha Recepción Final Municipal:</span> <span className={unit.municipalReceptionDate ? "text-ink" : "text-ink-meta"}>{unit.municipalReceptionDate ? formatLongDate(unit.municipalReceptionDate) : "Pendiente"}</span></p>
              <p><span className="text-ink-secondary">Fecha entrega a {personLower}:</span> <span className={unit.deliveryDate ? "text-ink" : "text-ink-meta"}>{unit.deliveryDate ? formatLongDate(unit.deliveryDate) : "Pendiente"}</span></p>
            </div>
            <a href={mapsUrl(project.location)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-bold text-accent hover:underline">
              Ver obra en el mapa
            </a>
            <div className="mt-3 border-t border-line-soft pt-3">
              <p className="text-xs font-bold text-ink-secondary">Representante de la obra</p>
              <RepresentativeContact representative={project.representative} className="mt-1" />
            </div>
          </Panel>

          <Panel title="Equipo y fechas">
            <InfoRow label="Equipo" value={crew ? `${crew.name}${crew.specialty ? ` (${crew.specialty})` : ""} · ${crew.contactName} · ${crew.phone}` : "Sin asignar"} />
            <InfoRow label="Visita inspectiva" value={ticket.visitDate ? formatDateAndTime(ticket.visitDate, ticket.visitTime) : "—"} />
            <InfoRow label="Trabajo programado" value={ticket.scheduledDate ? formatDateAndTime(ticket.scheduledDate, ticket.scheduledTime) : "—"} />
          </Panel>

          {canDiscardTickets(user) && (
            <Panel title="¿Está mal ingresado?">
              <p className="text-sm text-ink-secondary">
                Elimínalo del registro: deja de aparecer y de sumar en indicadores y estadísticas, y queda en «Mal ingresados».
              </p>
              <Button variant="danger" fullWidth className="mt-3" onClick={() => setDiscarding(true)}>Eliminar requerimiento</Button>
            </Panel>
          )}
        </aside>

        <div className="flex min-w-0 flex-col gap-4 lg:order-1">
          <Panel title="Requerimiento">
            <p className="text-sm text-ink-secondary">
              {[category?.name, ticket.room, `Ingresado el ${formatLongDate(ticket.createdAt)}`].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-2 whitespace-pre-line text-ink">{ticket.description}</p>
            {ticket.status === "VISITA_INSPECTIVA" && history?.findLast((entry) => entry.to === "VISITA_INSPECTIVA")?.comment && (
              <div className="mt-4 rounded-md bg-surface-secondary p-3 text-sm">
                <p className="font-bold text-ink">Diagnóstico de visita</p>
                <p className="mt-1 whitespace-pre-line text-ink-secondary">{history.findLast((entry) => entry.to === "VISITA_INSPECTIVA")!.comment}</p>
              </div>
            )}
            {ticket.reportedCategoryId !== ticket.categoryId && (
              <p className="mt-3 text-sm text-ink-secondary">
                Origen reportado por el {personLower}:{" "}
                {categories?.find((item) => item.id === ticket.reportedCategoryId)?.name ?? "—"}
              </p>
            )}
            {ticket.specialCase && (
              <div className="mt-4 rounded-md bg-accent-soft p-3 text-sm">
                <p className="font-bold text-accent">Caso especial</p>
                <p className="mt-1 text-ink-secondary">{ticket.specialCase.reason}</p>
              </div>
            )}
            {ticket.status === "NO_PROCEDE" && ticket.rejectionReason && (
              <div className="mt-4 rounded-md bg-danger/5 p-3 text-sm">
                <p className="font-bold text-danger">Motivo de no procede</p>
                <p className="mt-1 text-ink-secondary">{ticket.rejectionReason}</p>
              </div>
            )}
            {MEDIA_STAGES.map(({ stage, title }) => (
              <MediaStrip key={stage} title={title} items={ticket.media.filter((item) => item.stage === stage)} />
            ))}
            {!readOnly && (
              <Button variant="secondary" className="mt-4" onClick={() => setAddingMedia(true)}>Agregar fotos o video</Button>
            )}
          </Panel>

          {ticket.documents.length > 0 && (
            <Panel title="Documentos">
              <DocumentList documents={ticket.documents} />
            </Panel>
          )}

          <Panel title="Historial">
            {history === undefined || users === undefined ? (
              <ContentSkeleton label="Cargando historial…" lines={2} />
            ) : (
              <TicketHistory history={history} users={users} personLabel={person} />
            )}
          </Panel>
        </div>
      </div>

      {addingMedia && (
        <AddMediaDialog
          ticketId={ticket.id}
          onClose={() => setAddingMedia(false)}
          onAdded={() => {
            setAddingMedia(false);
            setNotice("Archivos agregados al requerimiento.");
          }}
        />
      )}

      {discarding && (
        <DiscardTicketDialog
          ticket={ticket}
          onClose={() => setDiscarding(false)}
          onDiscarded={(folio) => router.replace(`/admin/mal-ingresados?eliminado=${encodeURIComponent(folio)}`)}
        />
      )}

      <AssignOwnerDialog
        open={assigningOwner}
        unit={unit}
        personLabel={person}
        onClose={() => setAssigningOwner(false)}
        onAssigned={(ownerName) => {
          setAssigningOwner(false);
          setNotice(`${ownerName} asignado como ${personLower} de ${unitLabel(unit)}.`);
        }}
      />
    </div>
  );
}

/** PDFs cargados para el ticket; el archivo se abre desde IndexedDB de este navegador. */
function DocumentList({ documents }: { documents: TicketDocument[] }) {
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

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line-soft bg-surface p-5 shadow-card">
      <h2 className="mb-3 text-base">{title}</h2>
      {children}
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col py-1.5 text-sm">
      <span className="text-xs font-bold text-ink-secondary">{label}</span>
      <span className="text-ink">{value}</span>
    </div>
  );
}

const MEDIA_STAGES: { stage: TicketMediaStage; title: string }[] = [
  { stage: "PROBLEMA", title: "Problema reportado" },
  { stage: "VISITA", title: "Visita inspectiva" },
  { stage: "SOLUCION", title: "Solución" },
];

function MediaStrip({ title, items }: { title: string; items: TicketMedia[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-bold text-ink-secondary">{title}</p>
      <div className="flex gap-3 overflow-x-auto">
        {items.map((item, index) => (
          <MediaThumb
            key={item.id}
            url={item.url}
            type={item.type}
            durationSeconds={item.durationSeconds}
            label={`${title}, ${item.type === "VIDEO" ? "video" : "foto"} ${index + 1}`}
            linked
          />
        ))}
      </div>
    </div>
  );
}

const NEXT_STEP: Partial<Record<Ticket["status"], string>> = {
  INGRESADO: "Revisa si el requerimiento procede.",
  EN_REVISION: "Coordina la visita con el propietario y registra el diagnóstico, o marca el requerimiento como no procede.",
  ASIGNADO: "Asigna el equipo responsable para continuar con el trabajo.",
  VISITA_INSPECTIVA: "Revisa el diagnóstico de visita y asigna el equipo, o marca el requerimiento como no procede.",
  PROGRAMADO: "Cuando el equipo llegue a la vivienda, inicia el trabajo. Si cambia la fecha, reprograma.",
  EN_EJECUCION: "Al terminar, registra el trabajo realizado y pide la recepción.",
  EN_RECEPCION: "Esperando que el propietario confirme su conformidad.",
  CERRADO: "Requerimiento cerrado con la conformidad del propietario.",
  NO_PROCEDE: "Requerimiento cerrado como no procede.",
};

function NextStepInfo({ ticket, person }: { ticket: Ticket; person: string }) {
  const text = NEXT_STEP[ticket.status]?.replaceAll("propietario", person.toLocaleLowerCase("es"));
  return (
    <p className="text-sm text-ink-secondary">
      <span className="sr-only">Estado actual: {STATUS_LABEL[ticket.status]}. </span>
      {text}
    </p>
  );
}
