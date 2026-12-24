/**
 * Datos reales en Supabase. La app conserva su lógica local (reducer): cada cambio que toca datos
 * reales se calcula igual que siempre, se envía a `sync_entities` (que valida permisos por perfil
 * y escribe todo en una transacción) y luego se vuelve a leer `load_state` (filtrado por RLS).
 *
 * Real = lo que vino de Supabase (índice `DataState.remote`) o lo nuevo creado por una persona con
 * sesión real sobre datos reales. Todo lo demás (semilla, pantalla de pruebas) es de ejemplo y
 * queda solo en este navegador.
 */
import { hasGoogleSession } from "@/data/google-auth";
import { loadDocumentFile } from "@/data/document-store";
import { LOCAL_MEDIA_PREFIX, loadLocalMedia } from "@/data/media-upload";
import type { DataState } from "@/data/store";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { DiscardedTicket } from "@/lib/discarded-tickets";
import type { Ticket, TicketMedia } from "@/types/domain";

/** Colecciones que se guardan en Supabase (zonas y categorías son de referencia y se leen). */
export const REMOTE_COLLECTIONS = ["users", "projects", "units", "crews", "tickets", "statusHistory", "unitResponsibles"] as const;
export type RemoteCollection = (typeof REMOTE_COLLECTIONS)[number];
export type RemoteIndex = Record<RemoteCollection, string[]>;
export type RemoteSnapshot = Pick<DataState, RemoteCollection | "zones" | "categories">;

export const STORAGE_BUCKET = "postventa";
export const STORAGE_PREFIX = "sb:";

export function emptyRemoteIndex(): RemoteIndex {
  return { users: [], projects: [], units: [], crews: [], tickets: [], statusHistory: [], unitResponsibles: [] };
}

export function remoteIndexOf(snapshot: RemoteSnapshot): RemoteIndex {
  const index = emptyRemoteIndex();
  for (const key of REMOTE_COLLECTIONS) index[key] = snapshot[key].map((item) => item.id);
  return index;
}

type SyncErrorReason =
  | "SIN_PERMISO"
  | "CORREO_DUPLICADO"
  | "CODIGO_OBRA_DUPLICADO"
  | "UNIDAD_DUPLICADA"
  | "DUPLICADO"
  | "REFERENCIA_EJEMPLO"
  | "ARCHIVO"
  | "ERROR";

/**
 * Qué dato repetido rechazó la base de datos (error 23505), según la restricción que nombra el
 * mensaje. El código de obra es único en todas las zonas: un Jefe PostVenta no ve las obras de
 * otras zonas, así que solo el servidor detecta ese choque.
 */
export function duplicateReason(message: string): SyncErrorReason {
  if (message.includes("projects_code_key")) return "CODIGO_OBRA_DUPLICADO";
  if (message.includes("units_project_id_tower_floor_number_key")) return "UNIDAD_DUPLICADA";
  if (message.startsWith("CORREO_DUPLICADO") || /users_email/.test(message)) return "CORREO_DUPLICADO";
  return "DUPLICADO";
}

export class RemoteSyncError extends Error {
  constructor(
    readonly reason: SyncErrorReason,
    detail?: string,
  ) {
    super(detail ? `${reason}: ${detail}` : reason);
  }
}

/** Mensaje para mostrar a la persona cuando un cambio no se pudo guardar. */
export function remoteSyncMessage(error: unknown): string | null {
  if (!(error instanceof RemoteSyncError)) return null;
  switch (error.reason) {
    case "SIN_PERMISO":
      return "No tienes permiso para guardar este cambio.";
    case "CORREO_DUPLICADO":
      return "Ese correo ya está registrado.";
    case "CODIGO_OBRA_DUPLICADO":
      return "Ese código ya lo usa otra obra (puede ser de otra zona). Elige otro código.";
    case "UNIDAD_DUPLICADA":
      return "Esa unidad ya existe en la obra (misma torre, piso y número).";
    case "DUPLICADO":
      return "Ya existe un registro con esos datos. Revisa que no esté repetido.";
    case "REFERENCIA_EJEMPLO":
      return "Este registro real no puede usar datos de ejemplo (por ejemplo, un equipo o una obra de ejemplo). Elige uno real.";
    case "ARCHIVO":
      return "No pudimos subir un archivo adjunto. Inténtalo de nuevo.";
    case "ERROR":
      return "No pudimos guardar el cambio en el servidor. Revisa tu conexión e inténtalo de nuevo.";
  }
}

function currentUserId(): string | null {
  if (typeof document === "undefined") return null;
  const cookie = document.cookie.split("; ").find((item) => item.startsWith("pv_user_id="));
  return cookie ? decodeURIComponent(cookie.slice("pv_user_id=".length)) : null;
}

/** Hay sesión real: cookie de Supabase y la persona en sesión es del directorio (no de pruebas). */
export function isRemoteSession(state: DataState): boolean {
  const userId = currentUserId();
  return hasGoogleSession() && userId !== null && (state.remote?.users ?? []).includes(userId);
}

export async function loadRemoteSnapshot(): Promise<RemoteSnapshot | null> {
  if (!hasGoogleSession()) return null;
  const { data, error } = await supabaseBrowser().rpc("load_state");
  if (error || typeof data !== "object" || data === null) return null;
  const snapshot = data as Partial<RemoteSnapshot>;
  const keys = [...REMOTE_COLLECTIONS, "zones", "categories"] as const;
  if (!keys.every((key) => Array.isArray(snapshot[key]))) return null;
  return snapshot as RemoteSnapshot;
}

type Entity = { id: string };

function byId<T extends Entity>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

export interface PendingSync {
  payload: Partial<Record<RemoteCollection, Entity[]>> & { deleted?: { unitResponsibles: string[] } };
  /** Archivos por subir antes de enviar: fotos/videos y documentos PDF. */
  uploads: { path: string; load: () => Promise<Blob | null>; contentType?: string }[];
}

/**
 * Cambios de `prev` a `next` que corresponden a datos reales. El reducer reemplaza solo lo que
 * cambia (inmutable), así que comparar por referencia basta para saber qué se tocó.
 */
export function planSync(prev: DataState, next: DataState): PendingSync | null {
  const remote = prev.remote ?? emptyRemoteIndex();
  const isRemote = (key: RemoteCollection, id: string) => remote[key].includes(id);
  const prevMaps = Object.fromEntries(REMOTE_COLLECTIONS.map((key) => [key, byId(prev[key] as Entity[])])) as Record<RemoteCollection, Map<string, Entity>>;
  const isNew = (key: RemoteCollection, id: string) => !prevMaps[key].has(id);

  // Qué queda real en `next`: lo remoto, más lo nuevo cuyo "padre" es real.
  const realProjects = new Set(next.projects.filter((item) => isRemote("projects", item.id) || isNew("projects", item.id)).map((item) => item.id));
  const realUnits = new Set(next.units.filter((item) => isRemote("units", item.id) || (isNew("units", item.id) && realProjects.has(item.projectId))).map((item) => item.id));
  const realTickets = new Set(next.tickets.filter((item) => isRemote("tickets", item.id) || (isNew("tickets", item.id) && realUnits.has(item.unitId))).map((item) => item.id));
  const realCrews = new Set(next.crews.filter((item) => isRemote("crews", item.id) || isNew("crews", item.id)).map((item) => item.id));
  const realResponsibles = new Set(next.unitResponsibles.filter((item) => isRemote("unitResponsibles", item.id) || (isNew("unitResponsibles", item.id) && realUnits.has(item.unitId))).map((item) => item.id));
  // Una persona nueva es real salvo que solo aparezca ligada a unidades de ejemplo.
  const exampleUnitUserIds = new Set([
    ...next.units.filter((unit) => !realUnits.has(unit.id)).map((unit) => unit.ownerId),
    ...next.unitResponsibles.filter((item) => !realResponsibles.has(item.id)).map((item) => item.userId),
  ]);
  const realUserIds = new Set([
    ...next.units.filter((unit) => realUnits.has(unit.id)).map((unit) => unit.ownerId),
    ...next.unitResponsibles.filter((item) => realResponsibles.has(item.id)).map((item) => item.userId),
  ]);
  const realUsers = new Set(next.users.filter((item) => isRemote("users", item.id)
    || (isNew("users", item.id) && (realUserIds.has(item.id) || !exampleUnitUserIds.has(item.id)))).map((item) => item.id));

  const real: Record<RemoteCollection, (entity: Entity) => boolean> = {
    users: (entity) => realUsers.has(entity.id),
    projects: (entity) => realProjects.has(entity.id),
    units: (entity) => realUnits.has(entity.id),
    crews: (entity) => realCrews.has(entity.id),
    tickets: (entity) => realTickets.has(entity.id),
    statusHistory: (entity) => realTickets.has((entity as DataState["statusHistory"][number]).ticketId),
    unitResponsibles: (entity) => realResponsibles.has(entity.id),
  };

  const payload: PendingSync["payload"] = {};
  let count = 0;
  for (const key of REMOTE_COLLECTIONS) {
    const changed = (next[key] as Entity[]).filter((entity) => prevMaps[key].get(entity.id) !== entity && real[key](entity));
    if (changed.length > 0) {
      payload[key] = changed;
      count += changed.length;
    }
  }
  const nextResponsibles = byId(next.unitResponsibles);
  const deleted = remote.unitResponsibles.filter((id) => prevMaps.unitResponsibles.has(id) && !nextResponsibles.has(id));
  if (deleted.length > 0) {
    payload.deleted = { unitResponsibles: deleted };
    count += deleted.length;
  }
  if (count === 0) return null;

  // Toda referencia de un registro real debe apuntar a algo real (no a datos de ejemplo). Las que ya
  // venían de Supabase y no cambian son reales aunque el perfil no pueda ver a esa persona o equipo
  // (por ejemplo, el Jefe PostVenta no lee al Coordinador que ingresó el requerimiento).
  const kept = <T extends Entity>(key: RemoteCollection, entity: T, field: keyof T) =>
    isRemote(key, entity.id) && (prevMaps[key].get(entity.id) as T | undefined)?.[field] === entity[field];
  const knownUsers = (id: string | null) => id === null || realUsers.has(id);
  for (const ticket of (payload.tickets ?? []) as Ticket[]) {
    if (!realUnits.has(ticket.unitId)
      || (!knownUsers(ticket.createdById) && !kept("tickets", ticket, "createdById"))
      || (!knownUsers(ticket.encargadoId) && !kept("tickets", ticket, "encargadoId"))
      || (ticket.crewId !== null && !realCrews.has(ticket.crewId) && !kept("tickets", ticket, "crewId"))) {
      throw new RemoteSyncError("REFERENCIA_EJEMPLO", ticket.folio);
    }
  }
  for (const unit of (payload.units ?? []) as DataState["units"]) {
    if (!realProjects.has(unit.projectId) || (!knownUsers(unit.ownerId) && !kept("units", unit, "ownerId"))) throw new RemoteSyncError("REFERENCIA_EJEMPLO", unit.id);
  }
  for (const item of (payload.unitResponsibles ?? []) as DataState["unitResponsibles"]) {
    if ((!knownUsers(item.userId) && !kept("unitResponsibles", item, "userId"))
      || (!knownUsers(item.createdById) && !kept("unitResponsibles", item, "createdById"))) throw new RemoteSyncError("REFERENCIA_EJEMPLO", item.id);
  }
  for (const entry of (payload.statusHistory ?? []) as DataState["statusHistory"]) {
    if (!knownUsers(entry.changedById)) throw new RemoteSyncError("REFERENCIA_EJEMPLO", entry.id);
  }

  // Archivos: los medios locales (data URL o IndexedDB) se suben y la referencia pasa a "sb:".
  const uploads: PendingSync["uploads"] = [];
  if (payload.tickets) {
    payload.tickets = (payload.tickets as Ticket[]).map((ticket) => {
      const before = prevMaps.tickets.get(ticket.id) as Ticket | undefined;
      const knownDocs = new Set(isRemote("tickets", ticket.id) ? (before?.documents ?? []).map((doc) => doc.id) : []);
      for (const doc of ticket.documents) {
        if (!knownDocs.has(doc.id)) uploads.push({ path: `documentos/${doc.id}`, load: () => loadDocumentFile(doc.id).then((file) => (file && !file.type ? new Blob([file], { type: "application/pdf" }) : file)) });
      }
      const media = ticket.media.map((item): TicketMedia => {
        if (item.url.startsWith(STORAGE_PREFIX)) return item;
        const path = `media/${item.id}`;
        const url = item.url;
        uploads.push({ path, load: () => (url.startsWith(LOCAL_MEDIA_PREFIX) ? loadLocalMedia(url) : dataUrlToBlob(url)) });
        return { ...item, url: STORAGE_PREFIX + path };
      });
      return { ...ticket, media };
    });
  }
  return { payload, uploads };
}

async function dataUrlToBlob(url: string): Promise<Blob | null> {
  try {
    return await (await fetch(url)).blob();
  } catch {
    return null;
  }
}

/** Sube los archivos y envía los cambios en una transacción. Lanza `RemoteSyncError`. */
export async function pushSync(pending: PendingSync): Promise<void> {
  const supabase = supabaseBrowser();
  for (const upload of pending.uploads) {
    const blob = await upload.load();
    // Un documento que no está en este navegador ya no se puede subir: se registra igual.
    if (!blob) continue;
    const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(upload.path, blob, { upsert: false, contentType: upload.contentType ?? blob.type });
    if (error && !/exists|duplicate/i.test(error.message)) throw new RemoteSyncError("ARCHIVO", error.message);
  }
  const { error } = await supabase.rpc("sync_entities", { p: pending.payload });
  if (error) {
    if (error.code === "42501" || error.message.startsWith("SIN_PERMISO")) throw new RemoteSyncError("SIN_PERMISO", error.message);
    if (error.code === "23505" || error.message.startsWith("CORREO_DUPLICADO")) throw new RemoteSyncError(duplicateReason(error.message), error.message);
    throw new RemoteSyncError("ERROR", error.message);
  }
}

/** Llama a una función de requerimientos mal ingresados. Lanza `RemoteSyncError` si no se guardó. */
async function callDiscard(name: "discard_ticket" | "restore_ticket", args: Record<string, string>): Promise<void> {
  const { data, error } = await supabaseBrowser().rpc(name, args);
  if (error) throw new RemoteSyncError(error.code === "42501" ? "SIN_PERMISO" : "ERROR", error.message);
  const status = (data as { status?: string } | null)?.status;
  if (status !== "OK") throw new RemoteSyncError("ERROR", status);
}

export const discardRemoteTicket = (ticketId: string, folio: string, reason: string) =>
  callDiscard("discard_ticket", { p_ticket: ticketId, p_folio: folio, p_reason: reason });

export const restoreRemoteTicket = (ticketId: string) => callDiscard("restore_ticket", { p_ticket: ticketId });

/** Requerimientos reales eliminados por mal ingreso (la base de datos solo los entrega al Coordinador). */
export async function loadDiscardedTickets(): Promise<DiscardedTicket[]> {
  const { data, error } = await supabaseBrowser().rpc("discarded_tickets");
  if (error || !Array.isArray(data)) throw new RemoteSyncError("ERROR", error?.message);
  return data as DiscardedTicket[];
}

/**
 * Correlativos con que quedaron guardados: el servidor asigna el siguiente libre si el propuesto ya
 * existía en un requerimiento que esta persona no ve (eliminado o de otra unidad).
 */
export async function savedFolios(ticketIds: string[]): Promise<Map<string, string>> {
  const { data } = await supabaseBrowser().from("tickets").select("id, folio").in("id", ticketIds);
  return new Map((data ?? []).map((row: { id: string; folio: string }) => [row.id, row.folio]));
}

/** URL temporal (1 hora) de un archivo guardado en Supabase Storage ("sb:<ruta>"). */
export async function signedStorageUrl(reference: string): Promise<string | null> {
  // "?v=…" solo distingue versiones (foto de perfil reemplazada); no es parte de la ruta.
  const path = reference.slice(STORAGE_PREFIX.length).split("?")[0];
  const { data, error } = await supabaseBrowser().storage.from(STORAGE_BUCKET).createSignedUrl(path, 3600);
  return error ? null : data.signedUrl;
}

export async function downloadStorageFile(path: string): Promise<Blob | null> {
  if (!hasGoogleSession()) return null;
  const { data, error } = await supabaseBrowser().storage.from(STORAGE_BUCKET).download(path);
  return error ? null : data;
}

export interface PromotionSummary {
  units: number;
  owners: number;
  responsibles: number;
  tickets: number;
  /** Requerimientos que quedan solo en el navegador porque apuntan a personal o equipos de ejemplo. */
  skippedTickets: number;
}

/**
 * Pasar a datos reales una obra que hoy está solo en este navegador (por ejemplo, creada o
 * importada antes de la fase 1): la obra, sus unidades, sus propietarios y responsables, y los
 * requerimientos cuyas referencias se puedan enviar. Se arma con `planSync` comparando el estado
 * actual con uno "sin" esos registros, así viajan como nuevos y con las mismas validaciones.
 * No envía personal ni equipos de ejemplo: los requerimientos que los usan quedan solo aquí.
 */
export function planPromotion(state: DataState, projectId: string): { pending: PendingSync | null; summary: PromotionSummary } {
  const summary: PromotionSummary = { units: 0, owners: 0, responsibles: 0, tickets: 0, skippedTickets: 0 };
  const remote = state.remote ?? emptyRemoteIndex();
  const isRemote = (key: RemoteCollection, id: string) => remote[key].includes(id);
  if (!state.projects.some((project) => project.id === projectId) || isRemote("projects", projectId)) return { pending: null, summary };

  const users = byId(state.users);
  const unitIds = new Set(state.units.filter((unit) => unit.projectId === projectId).map((unit) => unit.id));
  const isOwnerCandidate = (id: string | null) => id !== null && !isRemote("users", id) && users.get(id)?.role === "PROPIETARIO";

  const owners = new Set(state.units.filter((unit) => unitIds.has(unit.id) && isOwnerCandidate(unit.ownerId)).map((unit) => unit.ownerId as string));
  const keptResponsibles = state.unitResponsibles.filter((item) =>
    unitIds.has(item.unitId) && !isRemote("unitResponsibles", item.id)
    && (isRemote("users", item.userId) || isOwnerCandidate(item.userId))
    && (isRemote("users", item.createdById) || owners.has(item.createdById) || isOwnerCandidate(item.createdById)));
  const promotedUsers = new Set([...owners, ...keptResponsibles.map((item) => item.userId).filter((id) => !isRemote("users", id))]);
  const isKnown = (id: string | null) => id === null || isRemote("users", id) || promotedUsers.has(id);

  const projectTickets = state.tickets.filter((ticket) => !ticket.discarded && unitIds.has(ticket.unitId) && !isRemote("tickets", ticket.id));
  const historyOf = (ticketId: string) => state.statusHistory.filter((entry) => entry.ticketId === ticketId);
  const promotedTickets = new Set(projectTickets
    .filter((ticket) => isKnown(ticket.createdById) && isKnown(ticket.encargadoId)
      && (ticket.crewId === null || isRemote("crews", ticket.crewId))
      && historyOf(ticket.id).every((entry) => isKnown(entry.changedById)))
    .map((ticket) => ticket.id));

  const keptResponsibleIds = new Set(keptResponsibles.map((item) => item.id));
  const prev: DataState = {
    ...state,
    projects: state.projects.filter((project) => project.id !== projectId),
    units: state.units.filter((unit) => !unitIds.has(unit.id)),
    unitResponsibles: state.unitResponsibles.filter((item) => !keptResponsibleIds.has(item.id)),
    tickets: state.tickets.filter((ticket) => !promotedTickets.has(ticket.id)),
    statusHistory: state.statusHistory.filter((entry) => !promotedTickets.has(entry.ticketId)),
    users: state.users.filter((user) => !promotedUsers.has(user.id)),
  };
  summary.units = unitIds.size;
  summary.owners = promotedUsers.size;
  summary.responsibles = keptResponsibles.length;
  summary.tickets = promotedTickets.size;
  summary.skippedTickets = projectTickets.length - promotedTickets.size;
  return { pending: planSync(prev, state), summary };
}
