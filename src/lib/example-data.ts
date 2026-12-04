import type { RemoteIndex } from "@/data/remote";
import type { Ticket } from "@/types/domain";

/**
 * Datos de ejemplo: todo lo que no viene de Supabase (la semilla de `src/mocks/data.ts` y lo creado
 * desde la pantalla de pruebas, que queda solo en este navegador). Se muestran con el distintivo
 * "Ejemplo" y no suman en indicadores ni estadísticas, que cuentan solo los casos reales.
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
