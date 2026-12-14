import type { Project, Role, User } from "@/types/domain";

/** Obra aprobada: las existentes y las del Coordinador siempre lo están. */
export function isProjectApproved(project: Pick<Project, "approvalStatus">): boolean {
  return !project.approvalStatus;
}

export const APPROVAL_LABEL = { PENDIENTE: "Pendiente de validación", RECHAZADA: "Rechazada" } as const;

/** Crean obras el Coordinador y el Jefe PostVenta (este, solo en sus zonas y por validar). */
export function canCreateProject(user: Pick<User, "role"> | null): boolean {
  return user?.role === "ADMIN" || user?.role === "ENCARGADO";
}

/**
 * Editar los datos de la obra: el Coordinador siempre; el Jefe PostVenta solo las de sus zonas
 * que aún no están aprobadas (al editarlas vuelven a quedar pendientes).
 */
export function canEditProject(user: Pick<User, "role" | "zoneIds"> | null, project: Pick<Project, "zoneId" | "approvalStatus">): boolean {
  if (user?.role === "ADMIN") return true;
  return user?.role === "ENCARGADO" && user.zoneIds.includes(project.zoneId) && !isProjectApproved(project);
}

export function canReviewProject(user: Pick<User, "role"> | null): boolean {
  return user?.role === "ADMIN";
}

/** Quién ve las obras aún no aprobadas: el Coordinador y los Jefes PostVenta (de su zona, por RLS/alcance). */
export function seesUnapprovedProjects(role: Role | null | undefined): boolean {
  return role === "ADMIN" || role === "ENCARGADO";
}

/** Estado de la obra que crea `actor`: aprobada si es el Coordinador, pendiente si es un Jefe PostVenta. */
export function approvalForNewProject(actor: Pick<User, "id" | "role">): Pick<Project, "approvalStatus" | "requestedById" | "rejectionReason"> {
  return actor.role === "ADMIN" ? {} : { approvalStatus: "PENDIENTE", requestedById: actor.id, rejectionReason: null };
}

/** Quita las obras no aprobadas, con sus unidades, responsables, requerimientos e historial. */
export function withoutUnapprovedProjects<S extends {
  projects: Project[];
  units: { id: string; projectId: string }[];
  unitResponsibles: { unitId: string }[];
  tickets: { id: string; unitId: string }[];
  statusHistory: { ticketId: string }[];
}>(state: S): S {
  const hidden = new Set(state.projects.filter((project) => !isProjectApproved(project)).map((project) => project.id));
  if (hidden.size === 0) return state;
  const hiddenUnits = new Set(state.units.filter((unit) => hidden.has(unit.projectId)).map((unit) => unit.id));
  const hiddenTickets = new Set(state.tickets.filter((ticket) => hiddenUnits.has(ticket.unitId)).map((ticket) => ticket.id));
  return {
    ...state,
    projects: state.projects.filter((project) => !hidden.has(project.id)),
    units: state.units.filter((unit) => !hiddenUnits.has(unit.id)),
    unitResponsibles: state.unitResponsibles.filter((item) => !hiddenUnits.has(item.unitId)),
    tickets: state.tickets.filter((ticket) => !hiddenTickets.has(ticket.id)),
    statusHistory: state.statusHistory.filter((entry) => !hiddenTickets.has(entry.ticketId)),
  };
}
