import { emptyRemoteIndex, REMOTE_COLLECTIONS, remoteIndexOf, type RemoteIndex, type RemoteSnapshot } from "@/data/remote";
import { actorCapacityFor, canManageResponsibles, hasAccessToUnit, isCommonArea, relationAllowedForUnit } from "@/lib/unit-access";
import { canDiscardTickets, MIN_DISCARD_REASON } from "@/lib/discarded-tickets";
import { canTransition, MAIN_FLOW } from "@/lib/ticket-status";
import {
  categories,
  crews,
  projects,
  statusHistory,
  tickets,
  units,
  unitResponsibles,
  users,
  zones,
} from "@/mocks/data";
import type {
  ProjectRepresentative,
  Project,
  Ticket,
  TicketChanges,
  TicketMedia,
  TicketStatus,
  TicketStatusHistory,
  Unit,
  UnitResponsible,
  User,
  WorkCrew,
  Zone,
  TicketCategory,
} from "@/types/domain";

export interface DataState {
  zones: Zone[];
  categories: TicketCategory[];
  users: User[];
  projects: Project[];
  units: Unit[];
  unitResponsibles: UnitResponsible[];
  crews: WorkCrew[];
  tickets: Ticket[];
  statusHistory: TicketStatusHistory[];
  /** Ids de lo que vino de Supabase (datos reales). No se guarda en el navegador. */
  remote?: RemoteIndex;
}

/** Fecha YYYY-MM-DD (hora local) a `days` días de hoy. */
function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("sv-SE");
}

/**
 * Agenda de la demo relativa a hoy: la visita del ticket EN_REVISION y el trabajo del PROGRAMADO
 * quedan siempre en los próximos días, para que el calendario del encargado nunca esté vacío.
 */
function withUpcomingAgenda(seedTickets: Ticket[]): Ticket[] {
  return seedTickets.map((ticket) => {
    if (ticket.status === "EN_REVISION") {
      return { ...ticket, visitDate: daysFromToday(2), visitTime: "10:00" };
    }
    if (ticket.status === "PROGRAMADO") {
      return { ...ticket, scheduledDate: daysFromToday(4), scheduledTime: "09:00" };
    }
    return ticket;
  });
}

/** Estado inicial con los datos de ejemplo (copia nueva cada vez: se usa también al restablecer). */
export function createSeedState(): DataState {
  const seed = structuredClone({ zones, categories, users, projects, units, unitResponsibles, crews, tickets, statusHistory });
  return { ...seed, tickets: withUpcomingAgenda(seed.tickets) };
}

export type DataAction =
  | { type: "CREATE_TICKET"; ticket: Ticket; historyId: string }
  /** El Coordinador elimina un requerimiento mal ingresado (o lo restaura). No se borra: se oculta. */
  | { type: "DISCARD_TICKET"; ticketId: string; actorId: string; reason: string; at: string }
  | { type: "RESTORE_TICKET"; ticketId: string; actorId: string }
  /** El personal Axis suma fotos o videos a un requerimiento ya ingresado, sin cambiar su estado. */
  | { type: "ADD_TICKET_MEDIA"; ticketId: string; actorId: string; media: TicketMedia[]; at: string }
  | { type: "MARK_SPECIAL_CASE"; ticketId: string; markedById: string; reason: string; markedAt: string; historyId: string }
  | {
      /**
       * Registro desde un documento cargado (correo, OI, OT, informe): crea o avanza tickets en un
       * solo paso, junto con los propietarios y unidades nuevas que el encargado confirmó. Valida
       * que ningún ticket existente retroceda en el flujo (el documento firmado reemplaza el clic
       * del propietario, por eso no se usa la validación por rol de canTransition).
       */
      type: "IMPORT_DOCUMENT";
      users: User[];
      units: Unit[];
      tickets: Ticket[];
      history: TicketStatusHistory[];
    }
  | {
      /** Agenda o reagenda la visita inspectiva sin cambiar el estado (solo mientras está EN_REVISION). */
      type: "SCHEDULE_VISIT";
      ticketId: string;
      visitDate: string;
      visitTime: string | null;
      changedById: string;
      comment: string;
      changedAt: string;
      historyId: string;
    }
  | {
      type: "TRANSITION_TICKET";
      ticketId: string;
      to: TicketStatus;
      changedById: string;
      comment?: string;
      changes?: TicketChanges;
      changedAt: string;
      historyId: string;
    }
  | { type: "CREATE_PROJECT"; project: Project }
  /** Datos o validación de la obra (aprobar, rechazar, reenviar). */
  | { type: "UPDATE_PROJECT"; projectId: string; changes: Partial<Omit<Project, "id">> }
  /** Obra completa desde la plantilla: la obra, sus propietarios nuevos y sus unidades, de una vez. */
  | { type: "CREATE_PROJECT_WITH_UNITS"; project: Project; users: User[]; units: Unit[] }
  | { type: "CREATE_UNIT"; unit: Unit }
  | { type: "UPDATE_UNIT"; unitId: string; changes: Partial<Omit<Unit, "id">> }
  | { type: "SET_PROJECT_REPRESENTATIVE"; projectId: string; representative: ProjectRepresentative | null }
  /** Misma fecha de recepción para todas las unidades de la obra (las fechas siguen siendo por unidad). */
  | { type: "SET_PROJECT_UNIT_DATES"; projectId: string; changes: Partial<Pick<Unit, "provisionalDeliveryDate" | "municipalReceptionDate">> }
  | { type: "CREATE_RESPONSIBLE"; responsible: UnitResponsible; actingUserId: string }
  | {
      type: "UPDATE_RESPONSIBLE";
      responsibleId: string;
      changes: Partial<Pick<UnitResponsible, "relation" | "relationNote" | "canSignConformity">>;
      actingUserId: string;
    }
  | { type: "DELETE_RESPONSIBLE"; responsibleId: string; actingUserId: string }
  | { type: "CREATE_CREW"; crew: WorkCrew }
  /** Crea o reemplaza equipos por id (importación del registro de subcontratos). */
  | { type: "UPSERT_CREWS"; crews: WorkCrew[] }
  | { type: "CREATE_USER"; user: User }
  | { type: "UPSERT_USER"; user: User }
  | { type: "UPDATE_USER"; userId: string; changes: Partial<Omit<User, "id">> }
  /** Reemplaza todo el estado (datos leídos del almacenamiento local o restablecidos). */
  | { type: "REPLACE_STATE"; state: DataState }
  /** Datos reales leídos de Supabase: reemplazan a los reales anteriores, sin tocar los de ejemplo. */
  | { type: "MERGE_REMOTE"; snapshot: RemoteSnapshot | null };

/** Ticket resultante de una transición; lo usan el reducer y `api.ts` para devolver la entidad resuelta. */
export function applyTransition(ticket: Ticket, to: TicketStatus, changedAt: string, changes: TicketChanges = {}): Ticket {
  const { media, documents, ...fields } = changes;
  return {
    ...ticket,
    ...fields,
    media: media ? [...ticket.media, ...media] : ticket.media,
    documents: documents ? [...ticket.documents, ...documents] : ticket.documents,
    status: to,
    updatedAt: changedAt,
  };
}

export function reducer(state: DataState, action: DataAction): DataState {
  switch (action.type) {
    case "CREATE_TICKET": {
      const creator = state.users.find(({ id }) => id === action.ticket.createdById);
      const createdUnit = state.units.find(({ id }) => id === action.ticket.unitId);
      if (creator?.role === "PROPIETARIO" && createdUnit && !hasAccessToUnit(creator, createdUnit, state.unitResponsibles, state.units)) {
        throw new Error("Not authorized to report on this unit");
      }
      const historyEntry: TicketStatusHistory = {
        id: action.historyId,
        ticketId: action.ticket.id,
        from: null,
        to: action.ticket.status,
        changedById: action.ticket.createdById,
        comment: null,
        actorCapacity: creator && createdUnit ? actorCapacityFor(creator, createdUnit, state.unitResponsibles, state.units) : null,
        createdAt: action.ticket.createdAt,
      };

      return {
        ...state,
        tickets: [...state.tickets, action.ticket],
        statusHistory: [...state.statusHistory, historyEntry],
      };
    }

    case "TRANSITION_TICKET": {
      const ticket = state.tickets.find(({ id }) => id === action.ticketId);
      if (ticket === undefined || ticket.discarded) {
        throw new Error(`Ticket not found: ${action.ticketId}`);
      }

      const changedBy = state.users.find(({ id }) => id === action.changedById);
      if (changedBy === undefined) {
        throw new Error(`User not found: ${action.changedById}`);
      }

      if (!canTransition(ticket.status, action.to, changedBy.role)) {
        throw new Error(`Invalid ticket transition: ${ticket.status} -> ${action.to}`);
      }

      const transitionedUnit = state.units.find(({ id }) => id === ticket.unitId);
      const historyEntry: TicketStatusHistory = {
        id: action.historyId,
        ticketId: ticket.id,
        from: ticket.status,
        to: action.to,
        changedById: action.changedById,
        comment: action.comment ?? null,
        actorCapacity: transitionedUnit ? actorCapacityFor(changedBy, transitionedUnit, state.unitResponsibles, state.units) : null,
        createdAt: action.changedAt,
      };

      return {
        ...state,
        tickets: state.tickets.map((item) =>
          item.id === ticket.id ? applyTransition(item, action.to, action.changedAt, action.changes) : item,
        ),
        statusHistory: [...state.statusHistory, historyEntry],
      };
    }

    case "ADD_TICKET_MEDIA": {
      const ticket = state.tickets.find(({ id }) => id === action.ticketId);
      const actor = state.users.find(({ id }) => id === action.actorId);
      if (!ticket || ticket.discarded || !actor || !["ADMIN", "ENCARGADO", "SUPERVISOR"].includes(actor.role)) throw new Error("Not authorized to add media");
      return {
        ...state,
        tickets: state.tickets.map((item) => (item.id === ticket.id ? { ...item, media: [...item.media, ...action.media], updatedAt: action.at } : item)),
      };
    }

    case "DISCARD_TICKET":
    case "RESTORE_TICKET": {
      const discarding = action.type === "DISCARD_TICKET";
      const ticket = state.tickets.find(({ id }) => id === action.ticketId);
      if (!ticket || Boolean(ticket.discarded) === discarding) throw new Error(`Ticket not found: ${action.ticketId}`);
      if (!canDiscardTickets(state.users.find(({ id }) => id === action.actorId))) throw new Error("Only the coordinator can discard tickets");
      if (discarding && action.reason.trim().length < MIN_DISCARD_REASON) throw new Error("Discard reason is too short");
      const discarded = discarding ? { reason: action.reason.trim(), byId: action.actorId, at: action.at } : null;
      return { ...state, tickets: state.tickets.map((item) => (item.id === ticket.id ? { ...item, discarded } : item)) };
    }

    case "MARK_SPECIAL_CASE": {
      const ticket = state.tickets.find(({ id }) => id === action.ticketId);
      const user = state.users.find(({ id }) => id === action.markedById);
      if (!ticket || !user || action.reason.trim().length < 10 || user.role === "PROPIETARIO" || ticket.specialCase !== null || !["EN_REVISION", "VISITA_INSPECTIVA"].includes(ticket.status)) {
        throw new Error("Invalid special case action");
      }
      const historyEntry: TicketStatusHistory = {
        id: action.historyId, ticketId: ticket.id, from: ticket.status, to: ticket.status,
        changedById: user.id, comment: `Caso especial: ${action.reason}`, actorCapacity: null, createdAt: action.markedAt,
      };
      return {
        ...state,
        tickets: state.tickets.map((item) => item.id === ticket.id
          ? { ...item, specialCase: { reason: action.reason, markedById: user.id, markedAt: action.markedAt }, updatedAt: action.markedAt }
          : item),
        statusHistory: [...state.statusHistory, historyEntry],
      };
    }

    case "IMPORT_DOCUMENT": {
      for (const ticket of action.tickets) {
        const existing = state.tickets.find(({ id }) => id === ticket.id);
        if (!existing) continue;
        const backwards = MAIN_FLOW.indexOf(ticket.status) < MAIN_FLOW.indexOf(existing.status);
        if (existing.status === "NO_PROCEDE" || backwards) {
          throw new Error(`Invalid document import for ticket ${ticket.id}`);
        }
      }

      const updated = new Map(action.tickets.map((ticket) => [ticket.id, ticket]));
      const newTickets = action.tickets.filter((ticket) => !state.tickets.some(({ id }) => id === ticket.id));

      // action.units puede traer unidades nuevas y unidades ya existentes que ganaron propietario
      // (ver Tarea 2): se actualizan por id en vez de duplicarlas.
      const updatedUnits = new Map(action.units.map((unit) => [unit.id, unit]));
      const newUnits = action.units.filter((unit) => !state.units.some(({ id }) => id === unit.id));

      return {
        ...state,
        users: [...state.users, ...action.users],
        units: [...state.units.map((unit) => updatedUnits.get(unit.id) ?? unit), ...newUnits],
        tickets: [...state.tickets.map((ticket) => updated.get(ticket.id) ?? ticket), ...newTickets],
        statusHistory: [...state.statusHistory, ...action.history],
      };
    }

    case "SCHEDULE_VISIT": {
      const ticket = state.tickets.find(({ id }) => id === action.ticketId);
      const user = state.users.find(({ id }) => id === action.changedById);
      if (!ticket || !user || user.role === "PROPIETARIO" || ticket.status !== "EN_REVISION") {
        throw new Error("Invalid schedule visit action");
      }

      const historyEntry: TicketStatusHistory = {
        id: action.historyId,
        ticketId: ticket.id,
        from: ticket.status,
        to: ticket.status,
        changedById: user.id,
        comment: action.comment,
        actorCapacity: null,
        createdAt: action.changedAt,
      };

      return {
        ...state,
        tickets: state.tickets.map((item) =>
          item.id === ticket.id
            ? { ...item, visitDate: action.visitDate, visitTime: action.visitTime, updatedAt: action.changedAt }
            : item,
        ),
        statusHistory: [...state.statusHistory, historyEntry],
      };
    }

    case "CREATE_PROJECT":
      return { ...state, projects: [...state.projects, action.project] };
    case "UPDATE_PROJECT":
      return {
        ...state,
        projects: state.projects.map((project) => (project.id === action.projectId ? { ...project, ...action.changes, id: project.id } : project)),
      };
    case "CREATE_PROJECT_WITH_UNITS":
      return {
        ...state,
        projects: [...state.projects, action.project],
        users: [...state.users, ...action.users],
        units: [...state.units, ...action.units.map(withoutCommonAreaOwner)],
      };
    case "CREATE_UNIT":
      return { ...state, units: [...state.units, withoutCommonAreaOwner(action.unit)] };
    case "SET_PROJECT_REPRESENTATIVE":
      return {
        ...state,
        projects: state.projects.map((project) => (project.id === action.projectId ? { ...project, representative: action.representative } : project)),
      };

    case "SET_PROJECT_UNIT_DATES":
      return {
        ...state,
        units: state.units.map((unit) => (unit.projectId === action.projectId ? { ...unit, ...action.changes, id: unit.id } : unit)),
      };

    case "UPDATE_UNIT":
      return {
        ...state,
        units: state.units.map((unit) => (unit.id === action.unitId ? withoutCommonAreaOwner({ ...unit, ...action.changes, id: unit.id }) : unit)),
      };

    case "CREATE_RESPONSIBLE": {
      const actor = state.users.find(({ id }) => id === action.actingUserId);
      const unit = state.units.find(({ id }) => id === action.responsible.unitId);
      if (!actor || !unit || !canManageResponsibles(actor, unit, state.projects)) {
        throw new Error("Not authorized to manage unit responsibles");
      }
      if (!relationAllowedForUnit(unit, action.responsible.relation)) throw new Error("Common areas only accept the committee administrator");
      return { ...state, unitResponsibles: [...state.unitResponsibles, action.responsible] };
    }

    case "UPDATE_RESPONSIBLE": {
      const actor = state.users.find(({ id }) => id === action.actingUserId);
      const responsible = state.unitResponsibles.find(({ id }) => id === action.responsibleId);
      const unit = responsible && state.units.find(({ id }) => id === responsible.unitId);
      if (!actor || !responsible || !unit || !canManageResponsibles(actor, unit, state.projects)) {
        throw new Error("Not authorized to manage unit responsibles");
      }
      if (!relationAllowedForUnit(unit, action.changes.relation ?? responsible.relation)) throw new Error("Common areas only accept the committee administrator");
      return {
        ...state,
        unitResponsibles: state.unitResponsibles.map((item) =>
          item.id === action.responsibleId ? { ...item, ...action.changes, id: item.id } : item,
        ),
      };
    }

    case "DELETE_RESPONSIBLE": {
      const actor = state.users.find(({ id }) => id === action.actingUserId);
      const responsible = state.unitResponsibles.find(({ id }) => id === action.responsibleId);
      const unit = responsible && state.units.find(({ id }) => id === responsible.unitId);
      if (!actor || !responsible || !unit || !canManageResponsibles(actor, unit, state.projects)) {
        throw new Error("Not authorized to manage unit responsibles");
      }
      return { ...state, unitResponsibles: state.unitResponsibles.filter((item) => item.id !== action.responsibleId) };
    }

    case "CREATE_CREW":
      return { ...state, crews: [...state.crews, action.crew] };
    case "UPSERT_CREWS": {
      const incoming = new Map(action.crews.map((crew) => [crew.id, crew]));
      const kept = state.crews.map((crew) => incoming.get(crew.id) ?? crew);
      const added = action.crews.filter((crew) => !state.crews.some(({ id }) => id === crew.id));
      return { ...state, crews: [...kept, ...added] };
    }
    case "CREATE_USER":
      return { ...state, users: [...state.users, action.user] };
    case "UPSERT_USER": {
      // Perfil que llega del directorio al ingresar con Google: las obras de un usuario ya
      // conocido se conservan si el directorio no las trae (pueden existir solo en este navegador).
      const existing = state.users.find((user) => user.id === action.user.id);
      if (!existing) return { ...state, users: [...state.users.filter((user) => user.email.toLowerCase() !== action.user.email.toLowerCase()), action.user] };
      const projectIds = action.user.projectIds.length > 0 ? action.user.projectIds : existing.projectIds;
      return { ...state, users: state.users.map((user) => (user.id === existing.id ? { ...action.user, projectIds } : user)) };
    }
    case "UPDATE_USER":
      return {
        ...state,
        users: state.users.map((user) => (user.id === action.userId ? { ...user, ...action.changes, id: user.id } : user)),
      };
    case "REPLACE_STATE":
      // Lo local se reemplaza (otra pestaña o "Restablecer"); los datos reales ya leídos se conservan.
      return state.remote ? mergeRemote({ ...action.state, remote: undefined }, remoteSnapshotOf(state)) : action.state;
    case "MERGE_REMOTE":
      return mergeRemote(state, action.snapshot);
  }
}

/**
 * Quita los datos reales anteriores y agrega los recién leídos (o ninguno, si `snapshot` es null:
 * se cerró la sesión). Zonas y categorías se suman por id. Lo de ejemplo queda intacto.
 */
export function mergeRemote(state: DataState, snapshot: RemoteSnapshot | null): DataState {
  const previous = state.remote ?? emptyRemoteIndex();
  const next: DataState = { ...state, remote: snapshot ? remoteIndexOf(snapshot) : undefined };
  for (const key of REMOTE_COLLECTIONS) {
    const incoming = (snapshot?.[key] ?? []) as { id: string }[];
    const drop = new Set([...previous[key], ...incoming.map((item) => item.id)]);
    (next as unknown as Record<string, { id: string }[]>)[key] = [...(state[key] as { id: string }[]).filter((item) => !drop.has(item.id)), ...incoming];
  }
  if (snapshot) {
    const zoneIds = new Set(state.zones.map((zone) => zone.id));
    const categoryIds = new Set(state.categories.map((category) => category.id));
    next.zones = [...state.zones, ...snapshot.zones.filter((zone) => !zoneIds.has(zone.id))];
    next.categories = [...state.categories, ...snapshot.categories.filter((category) => !categoryIds.has(category.id))];
  }
  return next;
}

/** Los datos reales que hay hoy en el estado, como si se acabaran de leer. */
export function remoteSnapshotOf(state: DataState): RemoteSnapshot | null {
  if (!state.remote) return null;
  const snapshot = { zones: state.zones, categories: state.categories } as RemoteSnapshot;
  for (const key of REMOTE_COLLECTIONS) {
    const ids = new Set(state.remote[key]);
    (snapshot as unknown as Record<string, { id: string }[]>)[key] = (state[key] as { id: string }[]).filter((item) => ids.has(item.id));
  }
  return snapshot;
}

/** Solo lo de ejemplo: lo que se guarda en este navegador (lo real vive en Supabase). */
export function localPart(state: DataState): DataState {
  if (!state.remote) return state;
  const local = { ...state, remote: undefined };
  for (const key of REMOTE_COLLECTIONS) {
    const ids = new Set(state.remote[key]);
    (local as unknown as Record<string, { id: string }[]>)[key] = (state[key] as { id: string }[]).filter((item) => !ids.has(item.id));
  }
  return local;
}

/** Un espacio común nunca tiene propietario (lo gestiona el comité; restricción también en Supabase, 0019). */
function withoutCommonAreaOwner(unit: Unit): Unit {
  return isCommonArea(unit) && unit.ownerId !== null ? { ...unit, ownerId: null } : unit;
}
