import { formatDateAndTime, unitLabel } from "@/lib/format";
import { mapsUrl } from "@/lib/geo";
import { ownerLabel } from "@/lib/project-types";
import { STATUS_LABEL } from "@/lib/ticket-status";
import { capacityOf, effectiveResponsibles } from "@/lib/unit-access";
import type { Project, Ticket, TicketStatusHistory, Unit, UnitResponsible, User } from "@/types/domain";
import type { StatsRow } from "@/lib/zone-stats";

/** Fotos del problema por requerimiento en el informe completo y en la tarjeta. */
export const DETAIL_PHOTOS_PER_TICKET = 4;
/** Tope de fichas para que el PDF siga siendo enviable por correo. */
export const DETAIL_MAX_TICKETS = 150;

export type ReportKind = "RESUMIDO" | "COMPLETO";

export interface DetailContact { label: string; name: string; phone: string; email: string }

export interface DetailEntry {
  folio: string;
  project: string;
  unit: string;
  /** Dirección de la unidad (casas y locales) o de la obra, con la comuna. */
  address: string;
  /** Enlace de Google Maps a la ubicación de la obra; vacío si no tiene. */
  mapUrl: string;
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
  /** Titular y responsables de la unidad; vacío salvo que se pida incluir el contacto. */
  contacts: DetailContact[];
  /** Referencias de fotos del problema (data URL o "sb:"); nunca videos. */
  photos: string[];
}

export interface DetailSources {
  history: TicketStatusHistory[];
  users: User[];
  projects: Project[];
  units?: Unit[];
  responsibles?: UnitResponsible[];
}

const shortDate = (iso: string) => new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Santiago" }).format(new Date(iso));

/** "Reina Norte 1450, Colina": dirección propia de la unidad o la de la obra, siempre con la comuna. */
export function detailAddress(unit: Unit | undefined, project: Project | undefined): string {
  const street = unit?.address?.trim() || project?.address?.trim() || "";
  const commune = project?.commune?.trim() ?? "";
  return street && commune && street.toLocaleLowerCase("es").includes(commune.toLocaleLowerCase("es")) ? street : [street, commune].filter(Boolean).join(", ");
}

/** Contacto del titular (no en espacios comunes) y de los responsables de la unidad, sin repetir personas. */
export function detailContacts(unit: Unit, project: Project | undefined, sources: Pick<DetailSources, "users" | "units" | "responsibles">): DetailContact[] {
  const contacts: DetailContact[] = [];
  const seen = new Set<string>();
  const add = (user: User | undefined, label: string) => {
    if (!user || seen.has(user.id)) return;
    seen.add(user.id);
    contacts.push({ label, name: user.name, phone: user.phone, email: user.email });
  };
  if (unit.ownerId && unit.type !== "ESPACIO_COMUN") add(sources.users.find((user) => user.id === unit.ownerId), ownerLabel(project?.type ?? "HABITACIONAL_ALTURA"));
  for (const responsible of effectiveResponsibles(unit, sources.responsibles ?? [], sources.units ?? [])) {
    const user = sources.users.find((item) => item.id === responsible.userId);
    if (user) add(user, capacityOf(user, unit, sources.responsibles ?? [], sources.units ?? []));
  }
  return contacts;
}

/** Ficha de un requerimiento (informe completo o tarjeta del detalle). */
export function detailEntry(
  input: { ticket: Ticket; unit: Unit | undefined; category: string; crew: string; days: number },
  sources: DetailSources,
  options: { includeContact: boolean },
): DetailEntry {
  const { ticket, unit, category, crew, days } = input;
  const project = sources.projects.find((item) => item.id === unit?.projectId);
  const diagnosis = sources.history
    .filter((entry) => entry.ticketId === ticket.id && entry.to === "VISITA_INSPECTIVA" && entry.comment)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.comment ?? "";
  const hasLocation = project && Number.isFinite(project.location?.lat) && Number.isFinite(project.location?.lng) && !(project.location.lat === 0 && project.location.lng === 0);
  return {
    folio: ticket.folio,
    project: project?.name ?? "Sin obra",
    unit: unit ? unitLabel(unit) : "Sin unidad",
    address: detailAddress(unit, project),
    mapUrl: hasLocation ? mapsUrl(project.location) : "",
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
    contacts: options.includeContact && unit ? detailContacts(unit, project, sources) : [],
    photos: ticket.media.filter((media) => media.type === "IMAGE" && media.stage === "PROBLEMA").slice(0, DETAIL_PHOTOS_PER_TICKET).map((media) => media.url),
  };
}

/**
 * Fichas del informe completo, en el orden de la tabla. Datos de contacto solo si `includeContact`
 * (el informe puede ir a un subcontrato): por defecto no salen datos personales.
 */
export function detailEntries(rows: StatsRow[], sources: DetailSources, options: { includeContact: boolean }): DetailEntry[] {
  return rows.slice(0, DETAIL_MAX_TICKETS).map((row) => detailEntry(row, sources, options));
}
