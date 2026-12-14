import type { RemoteIndex } from "@/data/remote";
import type { Project, Ticket, TicketStatusHistory, Unit, UnitResponsible, User, WorkCrew } from "@/types/domain";

/**
 * Datos de ejemplo: todo lo que no viene de Supabase (la semilla de `src/mocks/data.ts` y lo creado
 * desde la pantalla de pruebas, que queda solo en este navegador). Se muestran con el distintivo
 * "Ejemplo" y no suman en indicadores ni estadísticas, que cuentan solo los casos reales. Con sesión
 * real se ocultan (`withoutExamples`), salvo que el Coordinador los active (`showsExamples`).
 */
export interface ExampleChecks {
  isExampleTicket: (ticket: Ticket) => boolean;
  isExampleProject: (projectId: string) => boolean;
  isExampleUser: (userId: string) => boolean;
  /** Requerimientos que cuentan en las estadísticas: los reales, salvo que se pida incluir los de ejemplo. */
  ticketsForStats: (all: Ticket[], includeExamples: boolean) => Ticket[];
}

export function exampleChecks(remote: RemoteIndex | undefined): ExampleChecks {
  const tickets = new Set(remote?.tickets ?? []);
  const projects = new Set(remote?.projects ?? []);
  const users = new Set(remote?.users ?? []);
  return {
    isExampleTicket: (ticket) => !tickets.has(ticket.id),
    isExampleProject: (projectId) => !projects.has(projectId),
    isExampleUser: (userId) => !users.has(userId),
    ticketsForStats: (all, includeExamples) => (includeExamples ? all : all.filter((ticket) => tickets.has(ticket.id))),
  };
}

/**
 * Solo los datos reales: quita obras, unidades, responsables, requerimientos, historial, usuarios y
 * equipos que no vinieron de Supabase. Zonas y orígenes de falla son catálogos y se conservan.
 */
export function withoutExamples<S extends ExampleFilterable>(state: S): S {
  const remote = state.remote;
  const keep = (collection: keyof RemoteIndexLike) => new Set(remote?.[collection] ?? []);
  const tickets = keep("tickets");
  const units = keep("units");
  const projects = keep("projects");
  const users = keep("users");
  const crews = keep("crews");
  const responsibles = keep("unitResponsibles");
  return {
    ...state,
    projects: state.projects.filter((item) => projects.has(item.id)),
    units: state.units.filter((item) => units.has(item.id)),
    unitResponsibles: state.unitResponsibles.filter((item) => responsibles.has(item.id)),
    tickets: state.tickets.filter((item) => tickets.has(item.id)),
    statusHistory: state.statusHistory.filter((item) => tickets.has(item.ticketId)),
    users: state.users.filter((item) => users.has(item.id)),
    crews: state.crews.filter((item) => crews.has(item.id)),
  };
}

type RemoteIndexLike = Pick<RemoteIndex, "tickets" | "units" | "projects" | "users" | "crews" | "unitResponsibles">;

interface ExampleFilterable {
  remote?: RemoteIndexLike;
  projects: Project[];
  units: Unit[];
  unitResponsibles: UnitResponsible[];
  tickets: Ticket[];
  statusHistory: TicketStatusHistory[];
  users: User[];
  crews: WorkCrew[];
}

/**
 * Quién ve los datos de ejemplo. Con una sesión de ejemplo (pantalla de pruebas) todo es de ejemplo y
 * se ve. Con una sesión real se ocultan siempre, salvo que el Coordinador los active en su navegador.
 */
export function showsExamples(sessionUser: Pick<User, "id" | "role"> | null, remote: Pick<RemoteIndex, "users"> | undefined, coordinatorWantsExamples: boolean): boolean {
  if (sessionUser === null) return true;
  const realSession = (remote?.users ?? []).includes(sessionUser.id);
  if (!realSession) return true;
  return sessionUser.role === "ADMIN" && coordinatorWantsExamples;
}
