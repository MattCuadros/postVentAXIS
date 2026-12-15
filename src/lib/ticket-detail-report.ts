import { formatDateAndTime, unitLabel } from "@/lib/format";
import { ownerLabel } from "@/lib/project-types";
import { STATUS_LABEL } from "@/lib/ticket-status";
import type { Project, TicketStatusHistory, User } from "@/types/domain";
import type { StatsRow } from "@/lib/zone-stats";

/** Fotos del problema por requerimiento en el informe completo. */
export const DETAIL_PHOTOS_PER_TICKET = 4;
/** Tope de fichas para que el PDF siga siendo enviable por correo. */
export const DETAIL_MAX_TICKETS = 150;

export type ReportKind = "RESUMIDO" | "COMPLETO";

export interface DetailEntry {
  folio: string;
  project: string;
  unit: string;
  address: string;
  category: string;
  room: string;
  status: string;
  createdAt: string;
  days: number;
  visit: string;
  scheduled: string;
  crew: string;
  description: string;
  diagnosis: string;
  contact: { label: string; name: string; phone: string; email: string } | null;
  /** Referencias de fotos del problema (data URL o "sb:"); nunca videos. */
  photos: string[];
}

const shortDate = (iso: string) => new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Santiago" }).format(new Date(iso));

/**
 * Fichas del informe completo, en el orden de la tabla. Datos de contacto del titular solo si
 * `includeContact` (el informe puede ir a un subcontrato): por defecto no salen datos personales.
 */
export function detailEntries(
  rows: StatsRow[],
  sources: { history: TicketStatusHistory[]; users: User[]; projects: Project[] },
  options: { includeContact: boolean },
): DetailEntry[] {
  return rows.slice(0, DETAIL_MAX_TICKETS).map(({ ticket, unit, project, category, crew, days }) => {
    const projectInfo = sources.projects.find((item) => item.id === unit?.projectId);
    const diagnosis = sources.history
      .filter((entry) => entry.ticketId === ticket.id && entry.to === "VISITA_INSPECTIVA" && entry.comment)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.comment ?? "";
    const owner = options.includeContact && unit?.ownerId ? sources.users.find((user) => user.id === unit.ownerId) : undefined;
    const address = unit?.address || (projectInfo ? [projectInfo.address, projectInfo.commune].filter(Boolean).join(", ") : "");
    return {
      folio: ticket.folio,
      project,
      unit: unit ? unitLabel(unit) : "Sin unidad",
      address,
      category,
      room: ticket.room,
      status: STATUS_LABEL[ticket.status],
      createdAt: shortDate(ticket.createdAt),
      days: Math.floor(days),
      visit: ticket.visitDate ? formatDateAndTime(ticket.visitDate, ticket.visitTime) : "",
      scheduled: ticket.scheduledDate ? formatDateAndTime(ticket.scheduledDate, ticket.scheduledTime) : "",
      crew: ticket.crewId ? crew : "",
      description: ticket.description,
      diagnosis,
      contact: owner ? { label: ownerLabel(projectInfo?.type ?? "HABITACIONAL_ALTURA"), name: owner.name, phone: owner.phone, email: owner.email } : null,
      photos: ticket.media.filter((media) => media.type === "IMAGE" && media.stage === "PROBLEMA").slice(0, DETAIL_PHOTOS_PER_TICKET).map((media) => media.url),
    };
  });
}
