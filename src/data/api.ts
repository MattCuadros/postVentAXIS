"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  discardRemoteTicket, isRemoteSession, loadDiscardedTickets, planPromotion, planSync, pushSync, RemoteSyncError, restoreRemoteTicket, savedFolios,
  type PromotionSummary,
} from "@/data/remote";
import { applyTransition, reducer, type DataAction } from "@/data/store";
import { useDataContext } from "@/data/store-context";
import { delay } from "@/lib/delay";
import { findTicketByRefs, planImport, type ImportPlan, type ImportRowData } from "@/lib/document-import/plan";
import { folioMatches, type DiscardedTicket } from "@/lib/discarded-tickets";
import { nextFolio } from "@/lib/folio";
import { todayIso } from "@/lib/format";
import { allowedUnitTypes } from "@/lib/project-types";
import { approvalForNewProject, isProjectApproved } from "@/lib/project-approval";
import { isCommonArea, unitsForUser } from "@/lib/unit-access";
import { useVisibleState } from "@/data/use-show-examples";
import type {
  ProjectRepresentative,
  DocumentKind,
  Project,
  ResponsibleRelation,
  Ticket,
  TicketChanges,
  TicketMedia,
  TicketStatus,
  TicketStatusHistory,
  Unit,
  UnitResponsible,
  User,
  WorkCrew,
} from "@/types/domain";

export type CreateTicketInput = Omit<Ticket, "id" | "folio" | "status" | "createdAt" | "updatedAt" | "reportedCategoryId" | "specialCase" | "visitTime" | "scheduledTime" | "externalRefs" | "documents">;
export type CreateProjectInput = Omit<Project, "id">;
export type CreateUnitInput = Omit<Unit, "id">;
export type UpdateUnitInput = Partial<Omit<Unit, "id" | "projectId">>;
export type CreateCrewInput = Omit<WorkCrew, "id">;
export type CreateUserInput = Omit<User, "id">;
export type UpdateUserInput = Partial<Omit<User, "id">>;

/** Un requerimiento del documento, ya revisado y confirmado por el encargado. */
export interface ImportRequirementInput {
  row: ImportRowData;
  projectId: string;
  /** Unidad existente; o bien `newUnit` para crearla. */
  unitId: string | null;
  newUnit: Pick<Unit, "type" | "tower" | "floor" | "number" | "provisionalDeliveryDate" | "municipalReceptionDate" | "deliveryDate"> | null;
  /**
   * Propietario para la unidad nueva, o para una existente que aún no tenga uno: uno ya
   * registrado, o `newOwner` para crearlo. Ambos null si no hay datos de propietario.
   */
  ownerId: string | null;
  newOwner: Pick<User, "name" | "email" | "phone"> | null;
  categoryId: string;
  room: string;
  description: string;
  /** Fotos (JPEG en data URL) que se adjuntan al requerimiento como fotos del problema. */
  photos?: string[];
}

export interface ImportDocumentInput {
  kind: DocumentKind;
  documentId: string;
  fileName: string;
  size: number;
  userId: string;
  requirements: ImportRequirementInput[];
}

export interface ImportResult {
  ticket: Ticket;
  mode: ImportPlan["mode"];
}

function simulatedLatency(): Promise<void> {
  return delay(150 + Math.floor(Math.random() * 151));
}

export function useDataApi() {
  const { state, dispatch, refreshRemote } = useDataContext();
  // Lecturas: sin los datos de ejemplo cuando corresponde (ver useVisibleState). Escrituras: estado completo.
  const { state: view, examplesVisible } = useVisibleState();
  // Estado más reciente: dos escrituras seguidas no deben calcularse sobre una versión vieja.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  /**
   * Aplica un cambio. Si toca datos reales (y hay sesión real), primero lo guarda en Supabase
   * —que valida permisos— y luego relee lo real; si el servidor lo rechaza, no se aplica nada.
   */
  const commit = useCallback(async (action: DataAction): Promise<boolean> => {
    const prev = latest.current;
    const next = reducer(prev, action);
    const pending = isRemoteSession(prev) ? planSync(prev, next) : null;
    if (pending) await pushSync(pending);
    dispatch(action);
    latest.current = reducer(latest.current, action);
    if (pending) await refreshRemote();
    return pending !== null;
  }, [dispatch, refreshRemote]);

  /** El requerimiento con el correlativo definitivo, que en datos reales confirma el servidor. */
  const withSavedFolios = useCallback(async (saved: boolean, tickets: Ticket[]): Promise<Ticket[]> => {
    if (!saved) return tickets;
    const folios = await savedFolios(tickets.map((ticket) => ticket.id)).catch(() => new Map<string, string>());
    return tickets.map((ticket) => ({ ...ticket, folio: folios.get(ticket.id) ?? ticket.folio }));
  }, []);

  const getTickets = useCallback(async (): Promise<Ticket[]> => {
    await simulatedLatency();
    return view.tickets;
  }, [view.tickets]);

  const getTicket = useCallback(async (id: string): Promise<Ticket | undefined> => {
    await simulatedLatency();
    return view.tickets.find((ticket) => ticket.id === id);
  }, [view.tickets]);

  /** Tickets de las unidades donde la persona es titular o responsable. */
  const getTicketsForUser = useCallback(async (userId: string): Promise<Ticket[]> => {
    await simulatedLatency();
    const user = view.users.find((item) => item.id === userId);
    if (!user) return [];
    const unitIds = new Set(unitsForUser(user, view.units, view.unitResponsibles).map((unit) => unit.id));
    return view.tickets
      .filter((ticket) => unitIds.has(ticket.unitId))
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [view.tickets, view.units, view.users, view.unitResponsibles]);

  /** Tickets de las obras ubicadas en las zonas indicadas (bandeja del encargado). */
  const getTicketsByZones = useCallback(async (zoneIds: string[]): Promise<Ticket[]> => {
    await simulatedLatency();
    const projectIds = new Set(view.projects.filter((project) => zoneIds.includes(project.zoneId)).map((project) => project.id));
    const unitIds = new Set(view.units.filter((unit) => projectIds.has(unit.projectId)).map((unit) => unit.id));
    return view.tickets
      .filter((ticket) => unitIds.has(ticket.unitId))
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [view.projects, view.tickets, view.units]);

  const getTicketHistory = useCallback(async (ticketId: string): Promise<TicketStatusHistory[]> => {
    await simulatedLatency();
    return view.statusHistory
      .filter((entry) => entry.ticketId === ticketId)
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [view.statusHistory]);

  const getStatusHistory = useCallback(async (): Promise<TicketStatusHistory[]> => {
    await simulatedLatency();
    return view.statusHistory;
  }, [view.statusHistory]);

  const createTicket = useCallback(async (input: CreateTicketInput): Promise<Ticket> => {
    await simulatedLatency();
    const now = new Date().toISOString();
    const unit = state.units.find((item) => item.id === input.unitId);
    const project = state.projects.find((item) => item.id === unit?.projectId);
    const zone = state.zones.find((item) => item.id === project?.zoneId);
    if (!unit || !project || !zone) throw new Error("No encontramos la obra para generar el folio.");
    if (!isProjectApproved(project)) throw new Error("La obra está pendiente de validación del Coordinador: aún no recibe requerimientos.");
    const ticket: Ticket = {
      ...input,
      id: crypto.randomUUID(),
      folio: nextFolio(state.tickets, state.units, project, zone),
      reportedCategoryId: input.categoryId,
      specialCase: null,
      visitTime: null,
      scheduledTime: null,
      externalRefs: [],
      documents: [],
      status: "INGRESADO",
      createdAt: now,
      updatedAt: now,
    };

    const saved = await commit({ type: "CREATE_TICKET", ticket, historyId: crypto.randomUUID() });
    return (await withSavedFolios(saved, [ticket]))[0];
  }, [commit, state.projects, state.tickets, state.units, state.zones, withSavedFolios]);

  /** Suma fotos o videos a un requerimiento ya ingresado (personal Axis), sin cambiar su estado. */
  const addTicketMedia = useCallback(async (ticketId: string, actorId: string, media: TicketMedia[]): Promise<void> => {
    await simulatedLatency();
    await commit({ type: "ADD_TICKET_MEDIA", ticketId, actorId, media, at: new Date().toISOString() });
  }, [commit]);

  /**
   * Elimina del registro un requerimiento mal ingresado (solo el Coordinador, escribiendo su
   * correlativo): deja de verse y de sumar en todas partes y pasa a la lista «Mal ingresados».
   */
  const discardTicket = useCallback(async (ticketId: string, folio: string, reason: string, actorId: string): Promise<void> => {
    await simulatedLatency();
    const current = latest.current;
    const ticket = current.tickets.find((item) => item.id === ticketId);
    if (!ticket || !folioMatches(folio, ticket.folio)) throw new Error("El correlativo no corresponde al requerimiento.");
    const action: DataAction = { type: "DISCARD_TICKET", ticketId, actorId, reason, at: new Date().toISOString() };
    reducer(current, action); // Valida permiso y motivo antes de llamar al servidor.
    const real = (current.remote?.tickets ?? []).includes(ticketId);
    if (real) await discardRemoteTicket(ticketId, folio, reason);
    dispatch(action);
    if (real) await refreshRemote();
  }, [dispatch, refreshRemote]);

  /** Devuelve al registro un requerimiento eliminado, tal como estaba. */
  const restoreTicket = useCallback(async (ticketId: string, actorId: string): Promise<void> => {
    await simulatedLatency();
    const current = latest.current;
    const local = current.tickets.some((item) => item.id === ticketId) && !(current.remote?.tickets ?? []).includes(ticketId);
    if (local) {
      dispatch({ type: "RESTORE_TICKET", ticketId, actorId });
      return;
    }
    await restoreRemoteTicket(ticketId);
    await refreshRemote();
  }, [dispatch, refreshRemote]);

  /** Requerimientos mal ingresados: los reales y, si se están mostrando, los de ejemplo. */
  const getDiscardedTickets = useCallback(async (): Promise<DiscardedTicket[]> => {
    const remoteIds = new Set(state.remote?.tickets ?? []);
    const examples = examplesVisible
      ? state.tickets.filter((ticket): ticket is Ticket & DiscardedTicket => Boolean(ticket.discarded) && !remoteIds.has(ticket.id))
      : [];
    const real = isRemoteSession(state) ? await loadDiscardedTickets() : [];
    return [...real, ...examples].toSorted((a, b) => b.discarded.at.localeCompare(a.discarded.at));
  }, [examplesVisible, state]);

  const markSpecialCase = useCallback(async (ticketId: string, markedById: string, reason: string): Promise<Ticket> => {
    await simulatedLatency();
    const cleanReason = reason.trim();
    if (cleanReason.length < 10) throw new Error("Special case reason is too short");
    const ticket = state.tickets.find((item) => item.id === ticketId);
    if (!ticket) throw new Error(`Ticket not found: ${ticketId}`);
    const markedAt = new Date().toISOString();
    await commit({ type: "MARK_SPECIAL_CASE", ticketId, markedById, reason: cleanReason, markedAt, historyId: crypto.randomUUID() });
    return { ...ticket, specialCase: { reason: cleanReason, markedById, markedAt }, updatedAt: markedAt };
  }, [commit, state.tickets]);

  /** Agenda o reagenda la visita inspectiva de un ticket EN_REVISION, sin cambiar su estado. */
  const scheduleVisit = useCallback(async (
    ticketId: string,
    changedById: string,
    visitDate: string,
    visitTime: string | null,
    comment: string,
  ): Promise<Ticket> => {
    await simulatedLatency();
    const ticket = state.tickets.find((item) => item.id === ticketId);
    if (!ticket) throw new Error(`Ticket not found: ${ticketId}`);
    const changedAt = new Date().toISOString();
    await commit({
      type: "SCHEDULE_VISIT",
      ticketId,
      visitDate,
      visitTime,
      changedById,
      comment,
      changedAt,
      historyId: crypto.randomUUID(),
    });
    return { ...ticket, visitDate, visitTime, updatedAt: changedAt };
  }, [commit, state.tickets]);

  const transitionTicket = useCallback(async (
    ticketId: string,
    to: TicketStatus,
    changedById: string,
    comment?: string,
    changes?: TicketChanges,
  ): Promise<Ticket> => {
    await simulatedLatency();
    const existingTicket = state.tickets.find((ticket) => ticket.id === ticketId);
    if (existingTicket === undefined) {
      throw new Error(`Ticket not found: ${ticketId}`);
    }

    const changedAt = new Date().toISOString();
    await commit({
      type: "TRANSITION_TICKET",
      ticketId,
      to,
      changedById,
      comment,
      changes,
      changedAt,
      historyId: crypto.randomUUID(),
    });

    return applyTransition(existingTicket, to, changedAt, changes);
  }, [commit, state.tickets]);

  /** Registra los requerimientos de un documento cargado (crea o avanza tickets). Un solo dispatch. */
  const importDocument = useCallback(async (input: ImportDocumentInput): Promise<ImportResult[]> => {
    await simulatedLatency();
    const today = todayIso();
    const newUsers: User[] = [];
    // Unidades nuevas y unidades existentes que ganan propietario en esta carga (Tarea 2): se
    // acumulan aquí para que las siguientes filas del mismo documento vean la versión al día.
    const unitsById = new Map<string, Unit>(state.units.map((item) => [item.id, item]));
    const changedUnitIds = new Set<string>();
    const tickets: Ticket[] = [];
    const history: TicketStatusHistory[] = [];
    const results: ImportResult[] = [];
    const uploader = state.users.find((item) => item.id === input.userId);
    const document = {
      id: input.documentId,
      kind: input.kind,
      fileName: input.fileName,
      size: input.size,
      uploadedById: input.userId,
      uploadedAt: new Date().toISOString(),
    };

    for (const requirement of input.requirements) {
      const project = state.projects.find((item) => item.id === requirement.projectId);
      const zone = state.zones.find((item) => item.id === project?.zoneId);
      if (!project || !zone) throw new Error("Obra no encontrada");
      if (!isProjectApproved(project)) throw new Error(`La obra ${project.name} está pendiente de validación del Coordinador: aún no recibe requerimientos.`);
      if (uploader?.role === "SUPERVISOR") {
        const existing = requirement.unitId ? state.units.find((item) => item.id === requirement.unitId) : undefined;
        if (!existing || requirement.newUnit || requirement.newOwner || (requirement.ownerId && requirement.ownerId !== existing.ownerId)) {
          throw new Error("El Supervisor registra requerimientos solo en unidades existentes, sin crear unidades ni propietarios.");
        }
      }

      // El correo/documento puede traer un propietario existente (ownerId) o datos para crear uno
      // nuevo (newOwner); null si no trae ninguno (la unidad queda, o sigue, sin propietario).
      const resolveOwnerId = (): string | null => {
        if (requirement.ownerId) return requirement.ownerId;
        if (!requirement.newOwner) return null;
        const email = requirement.newOwner.email.toLowerCase();
        const known = [...state.users, ...newUsers].find((user) => user.email.toLowerCase() === email);
        if (known) return known.id;
        const owner: User = { ...requirement.newOwner, id: crypto.randomUUID(), role: "PROPIETARIO", zoneIds: [], projectIds: [], active: true };
        newUsers.push(owner);
        return owner.id;
      };

      let unit = requirement.unitId ? unitsById.get(requirement.unitId) : undefined;
      const wanted = requirement.newUnit;
      if (wanted && !allowedUnitTypes(project.type).includes(wanted.type)) {
        throw new Error(`Unit type ${wanted.type} is not allowed for project ${project.id}`);
      }
      if (!unit && wanted) {
        // Varias filas del mismo documento pueden traer la misma unidad nueva: se crea una sola vez.
        unit = [...unitsById.values()].find((item) =>
          item.projectId === project.id &&
          item.type === wanted.type &&
          (item.tower ?? "") === (wanted.tower ?? "") &&
          item.number.toUpperCase() === wanted.number.toUpperCase(),
        );
      }
      if (!unit && wanted) {
        unit = { ...wanted, id: crypto.randomUUID(), projectId: project.id, ownerId: isCommonArea(wanted) ? null : resolveOwnerId() };
        unitsById.set(unit.id, unit);
        changedUnitIds.add(unit.id);
      }
      if (!unit) throw new Error("Unidad no encontrada");

      // Unidad ya existente (o recién creada en esta misma carga) sin propietario: si esta fila
      // trae datos de propietario, se le asigna (Tarea 2.5; el origen de esos datos se amplía en
      // la Tarea 4 con el remitente del correo).
      if (unit.ownerId === null && !isCommonArea(unit)) {
        const ownerId = resolveOwnerId();
        if (ownerId) {
          unit = { ...unit, ownerId };
          unitsById.set(unit.id, unit);
          changedUnitIds.add(unit.id);
        }
      }

      // Tickets vigentes: los del store con los cambios de esta carga, más los creados en ella.
      const allTickets = [
        ...state.tickets.map((ticket) => tickets.find(({ id }) => id === ticket.id) ?? ticket),
        ...tickets.filter((ticket) => !state.tickets.some(({ id }) => id === ticket.id)),
      ];
      const existing = findTicketByRefs(allTickets.filter((ticket) => !ticket.discarded), requirement.row.externalRefs);
      const plan = planImport(requirement.row, existing, today);
      const lastAt = plan.steps.at(-1)?.at ?? new Date().toISOString();
      const scheduleChanges = {
        ...(plan.visit ? { visitDate: plan.visit.date, visitTime: plan.visit.time } : {}),
        ...(plan.scheduled ? { scheduledDate: plan.scheduled.date, scheduledTime: plan.scheduled.time } : {}),
      };

      const photoMedia: TicketMedia[] = (requirement.photos ?? []).map((url) => ({
        id: crypto.randomUUID(),
        url,
        type: "IMAGE",
        durationSeconds: null,
        stage: "PROBLEMA",
        uploadedById: input.userId,
        createdAt: new Date().toISOString(),
      }));

      let ticket: Ticket;
      if (existing) {
        const refs = [...new Set([...existing.externalRefs, ...requirement.row.externalRefs])];
        ticket = {
          ...existing,
          ...scheduleChanges,
          status: plan.status,
          externalRefs: refs,
          documents: [...existing.documents, document],
          media: [...existing.media, ...photoMedia],
          encargadoId: existing.encargadoId ?? input.userId,
          updatedAt: lastAt,
        };
      } else {
        const createdAt = plan.steps[0]?.at ?? new Date().toISOString();
        ticket = {
          id: crypto.randomUUID(),
          folio: nextFolio(allTickets, [...unitsById.values()], project, zone),
          unitId: unit.id,
          categoryId: requirement.categoryId,
          reportedCategoryId: requirement.categoryId,
          room: requirement.room,
          description: requirement.description,
          status: plan.status,
          media: photoMedia,
          createdById: input.userId,
          encargadoId: input.userId,
          crewId: null,
          visitDate: null,
          visitTime: null,
          scheduledDate: null,
          scheduledTime: null,
          ...scheduleChanges,
          rejectionReason: null,
          specialCase: null,
          externalRefs: requirement.row.externalRefs,
          documents: [document],
          createdAt,
          updatedAt: lastAt,
        };
      }

      const index = tickets.findIndex(({ id }) => id === ticket.id);
      if (index >= 0) tickets[index] = ticket;
      else tickets.push(ticket);

      let from = existing?.status ?? null;
      for (const step of plan.steps) {
        history.push({
          id: crypto.randomUUID(),
          ticketId: ticket.id,
          from,
          to: step.to,
          changedById: input.userId,
          comment: step.comment,
          actorCapacity: null,
          createdAt: step.at,
        });
        from = step.to;
      }
      results.push({ ticket, mode: plan.mode });
    }

    const units = [...changedUnitIds].map((id) => unitsById.get(id)!);
    const saved = await commit({ type: "IMPORT_DOCUMENT", users: newUsers, units, tickets, history });
    const final = await withSavedFolios(saved, results.map((result) => result.ticket));
    return results.map((result, index) => ({ ...result, ticket: final[index] }));
  }, [commit, state.projects, state.tickets, state.units, state.users, state.zones, withSavedFolios]);

  /** Unidades donde la persona es titular o responsable. */
  const getUnitsForUser = useCallback(async (userId: string): Promise<Unit[]> => {
    await simulatedLatency();
    const user = view.users.find((item) => item.id === userId);
    return user ? unitsForUser(user, view.units, view.unitResponsibles) : [];
  }, [view.units, view.users, view.unitResponsibles]);

  /** Todos los responsables de todas las unidades; se filtra por unidad en quien la use. */
  const getUnitResponsibles = useCallback(async (): Promise<UnitResponsible[]> => {
    await simulatedLatency();
    return view.unitResponsibles;
  }, [view.unitResponsibles]);

  const createResponsible = useCallback(
    async (
      unitId: string,
      input: { userId: string; relation: ResponsibleRelation; relationNote: string | null; canSignConformity: boolean },
      actingUserId: string,
    ): Promise<UnitResponsible> => {
      await simulatedLatency();
      const responsible: UnitResponsible = {
        id: crypto.randomUUID(),
        unitId,
        ...input,
        createdAt: new Date().toISOString(),
        createdById: actingUserId,
      };
      await commit({ type: "CREATE_RESPONSIBLE", responsible, actingUserId });
      return responsible;
    },
    [commit],
  );

  const updateResponsible = useCallback(
    async (
      responsibleId: string,
      changes: Partial<Pick<UnitResponsible, "relation" | "relationNote" | "canSignConformity">>,
      actingUserId: string,
    ): Promise<void> => {
      await simulatedLatency();
      await commit({ type: "UPDATE_RESPONSIBLE", responsibleId, changes, actingUserId });
    },
    [commit],
  );

  const deleteResponsible = useCallback(async (responsibleId: string, actingUserId: string): Promise<void> => {
    await simulatedLatency();
    await commit({ type: "DELETE_RESPONSIBLE", responsibleId, actingUserId });
  }, [commit]);

  const getUnits = useCallback(async (): Promise<Unit[]> => {
    await simulatedLatency();
    return view.units;
  }, [view.units]);

  const getProjects = useCallback(async (): Promise<Project[]> => {
    await simulatedLatency();
    return view.projects;
  }, [view.projects]);

  const getUsers = useCallback(async (): Promise<User[]> => {
    await simulatedLatency();
    return view.users;
  }, [view.users]);

  const getCrewsByZone = useCallback(async (zoneId: string): Promise<WorkCrew[]> => {
    await simulatedLatency();
    return view.crews.filter((crew) => crew.zoneId === zoneId);
  }, [view.crews]);

  const getCrews = useCallback(async (): Promise<WorkCrew[]> => {
    await simulatedLatency();
    return view.crews;
  }, [view.crews]);

  const getCategories = useCallback(async () => {
    await simulatedLatency();
    return state.categories;
  }, [state.categories]);

  const getZones = useCallback(async () => {
    await simulatedLatency();
    return state.zones;
  }, [state.zones]);

  /** Obra nueva. Si la crea un Jefe PostVenta queda pendiente de validación del Coordinador. */
  const createProject = useCallback(async (input: CreateProjectInput, actor: Pick<User, "id" | "role">): Promise<Project> => {
    await simulatedLatency();
    if (state.projects.some((project) => project.code === input.code)) throw new Error("Project code already exists");
    const project: Project = { ...input, ...approvalForNewProject(actor), id: crypto.randomUUID() };
    await commit({ type: "CREATE_PROJECT", project });
    return project;
  }, [commit, state.projects]);

  /**
   * Corrige los datos de la obra. Si la edita un Jefe PostVenta (solo obras sin aprobar), vuelve a
   * quedar pendiente: así reenvía una obra rechazada.
   */
  const updateProject = useCallback(async (projectId: string, changes: Partial<Omit<Project, "id" | "approvalStatus" | "requestedById" | "rejectionReason">>, actor: Pick<User, "id" | "role">): Promise<Project> => {
    await simulatedLatency();
    const current = latest.current.projects.find((project) => project.id === projectId);
    if (!current) throw new Error(`Project not found: ${projectId}`);
    if (changes.code && latest.current.projects.some((project) => project.id !== projectId && project.code === changes.code)) throw new Error("Project code already exists");
    const resubmit = actor.role !== "ADMIN" ? { approvalStatus: "PENDIENTE" as const, requestedById: actor.id, rejectionReason: null } : {};
    await commit({ type: "UPDATE_PROJECT", projectId, changes: { ...changes, ...resubmit } });
    return { ...current, ...changes, ...resubmit };
  }, [commit]);

  /** Validación del Coordinador: aprueba la obra o la rechaza con un motivo (queda a la vista de quien la pidió). */
  const reviewProject = useCallback(async (projectId: string, decision: { approve: true } | { approve: false; reason: string }): Promise<void> => {
    await simulatedLatency();
    const changes: Partial<Project> = decision.approve
      ? { approvalStatus: null, rejectionReason: null }
      : { approvalStatus: "RECHAZADA", rejectionReason: decision.reason.trim().slice(0, 500) };
    await commit({ type: "UPDATE_PROJECT", projectId, changes });
  }, [commit]);

  /**
   * Obra nueva con sus unidades y propietarios nuevos en un solo cambio (plantilla Excel): con
   * sesión real se guarda todo en una transacción, o nada.
   */
  const createProjectWithUnits = useCallback(async (
    input: CreateProjectInput,
    units: Omit<CreateUnitInput, "projectId">[],
    newOwners: CreateUserInput[],
    actor: Pick<User, "id" | "role">,
  ): Promise<{ project: Project; users: User[]; units: Unit[] }> => {
    await simulatedLatency();
    if (latest.current.projects.some((project) => project.code === input.code)) throw new Error("Project code already exists");
    const allowed = allowedUnitTypes(input.type);
    if (units.some((unit) => !allowed.includes(unit.type))) throw new Error("Unit type is not allowed for this project");
    const project: Project = { ...input, ...approvalForNewProject(actor), id: crypto.randomUUID() };
    const users: User[] = newOwners.map((owner) => ({ ...owner, id: crypto.randomUUID() }));
    const byEmail = new Map(users.map((user) => [user.email.toLowerCase(), user.id]));
    const created: Unit[] = units.map((unit) => ({
      ...unit,
      projectId: project.id,
      // Un propietario nuevo llega con su correo en ownerId ("new:<correo>") hasta tener id.
      ownerId: unit.ownerId?.startsWith("new:") ? byEmail.get(unit.ownerId.slice(4).toLowerCase()) ?? null : unit.ownerId,
      id: crypto.randomUUID(),
    }));
    await commit({ type: "CREATE_PROJECT_WITH_UNITS", project, users, units: created });
    return { project, users, units: created };
  }, [commit]);

  const createUnit = useCallback(async (input: CreateUnitInput): Promise<Unit> => {
    await simulatedLatency();
    const project = state.projects.find((item) => item.id === input.projectId);
    if (!project || !allowedUnitTypes(project.type).includes(input.type)) throw new Error("Unit type is not allowed for this project");
    const unit: Unit = { ...input, id: crypto.randomUUID() };
    await commit({ type: "CREATE_UNIT", unit });
    return unit;
  }, [commit, state.projects]);

  const updateUnit = useCallback(async (unitId: string, changes: UpdateUnitInput): Promise<Unit> => {
    await simulatedLatency();
    const existingUnit = state.units.find((unit) => unit.id === unitId);
    if (existingUnit === undefined) {
      throw new Error(`Unit not found: ${unitId}`);
    }
    const project = state.projects.find((item) => item.id === existingUnit.projectId);
    if (project && !allowedUnitTypes(project.type).includes(changes.type ?? existingUnit.type)) throw new Error("Unit type is not allowed for this project");

    const unit: Unit = { ...existingUnit, ...changes, id: existingUnit.id };
    await commit({ type: "UPDATE_UNIT", unitId, changes });
    return unit;
  }, [commit, state.projects, state.units]);

  /**
   * Pasa a datos reales (Supabase) una obra que hoy está solo en este navegador, con sus unidades,
   * propietarios, responsables y requerimientos. Requiere sesión real del Coordinador.
   */
  const promoteProject = useCallback(async (projectId: string): Promise<PromotionSummary> => {
    const current = latest.current;
    if (!isRemoteSession(current)) throw new RemoteSyncError("SIN_PERMISO", "sin sesión real");
    const { pending, summary } = planPromotion(current, projectId);
    if (pending) {
      await pushSync(pending);
      await refreshRemote();
    }
    return summary;
  }, [refreshRemote]);

  /** Guarda (o quita, con null) el representante de la obra. Solo el Coordinador. */
  const setProjectRepresentative = useCallback(async (projectId: string, representative: ProjectRepresentative | null): Promise<void> => {
    await simulatedLatency();
    if (!state.projects.some((project) => project.id === projectId)) throw new Error(`Project not found: ${projectId}`);
    await commit({ type: "SET_PROJECT_REPRESENTATIVE", projectId, representative });
  }, [commit, state.projects]);

  /** Aplica las fechas de recepción a todas las unidades de la obra. Devuelve cuántas cambió. */
  const setProjectUnitDates = useCallback(async (projectId: string, changes: Partial<Pick<Unit, "provisionalDeliveryDate" | "municipalReceptionDate">>): Promise<number> => {
    await simulatedLatency();
    const count = state.units.filter((unit) => unit.projectId === projectId).length;
    if (count > 0) await commit({ type: "SET_PROJECT_UNIT_DATES", projectId, changes });
    return count;
  }, [commit, state.units]);

  const createCrew = useCallback(async (input: CreateCrewInput): Promise<WorkCrew> => {
    await simulatedLatency();
    const crew: WorkCrew = { ...input, id: crypto.randomUUID() };
    await commit({ type: "CREATE_CREW", crew });
    return crew;
  }, [commit]);

  /** Crea o actualiza varios equipos de una vez (registro de subcontratos del cierre de obra). */
  const upsertCrews = useCallback(async (crews: WorkCrew[]): Promise<void> => {
    await simulatedLatency();
    if (crews.length > 0) await commit({ type: "UPSERT_CREWS", crews });
  }, [commit]);

  const createUser = useCallback(async (input: CreateUserInput): Promise<User> => {
    await simulatedLatency();
    const user: User = { ...input, id: crypto.randomUUID() };
    await commit({ type: "CREATE_USER", user });
    return user;
  }, [commit]);

  const updateUser = useCallback(async (userId: string, changes: UpdateUserInput): Promise<User> => {
    await simulatedLatency();
    const existingUser = state.users.find((user) => user.id === userId);
    if (existingUser === undefined) {
      throw new Error(`User not found: ${userId}`);
    }

    const user: User = { ...existingUser, ...changes, id: existingUser.id };
    await commit({ type: "UPDATE_USER", userId, changes });
    return user;
  }, [commit, state.users]);

  return useMemo(() => ({
    getTickets,
    getTicket,
    getTicketsForUser,
    getTicketsByZones,
    getTicketHistory,
    getStatusHistory,
    createTicket,
    transitionTicket,
    markSpecialCase,
    addTicketMedia,
    discardTicket,
    restoreTicket,
    getDiscardedTickets,
    scheduleVisit,
    importDocument,
    getUnitsForUser,
    getUnits,
    getUnitResponsibles,
    createResponsible,
    updateResponsible,
    deleteResponsible,
    getProjects,
    getUsers,
    getCrewsByZone,
    getCrews,
    getCategories,
    getZones,
    createProject,
    updateProject,
    reviewProject,
    createProjectWithUnits,
    createUnit,
    updateUnit,
    setProjectUnitDates,
    setProjectRepresentative,
    promoteProject,
    createCrew,
    upsertCrews,
    createUser,
    updateUser,
  }), [
    createCrew,
    upsertCrews,
    createProject,
    updateProject,
    reviewProject,
    createProjectWithUnits,
    createTicket,
    createUnit,
    updateUnit,
    setProjectUnitDates,
    setProjectRepresentative,
    promoteProject,
    createUser,
    getCategories,
    getCrews,
    getCrewsByZone,
    getProjects,
    getStatusHistory,
    getTicket,
    getTicketHistory,
    getTickets,
    getTicketsForUser,
    getTicketsByZones,
    getUnits,
    getUnitsForUser,
    getUnitResponsibles,
    createResponsible,
    updateResponsible,
    deleteResponsible,
    getUsers,
    getZones,
    transitionTicket,
    markSpecialCase,
    addTicketMedia,
    discardTicket,
    restoreTicket,
    getDiscardedTickets,
    scheduleVisit,
    importDocument,
    updateUser,
  ]);
}
