import type { Ticket, TicketDiscard, TicketStatusHistory, User } from "@/types/domain";

/** Requerimiento mal ingresado, tal como se muestra en la lista del Coordinador. */
export interface DiscardedTicket extends Pick<Ticket, "id" | "folio" | "unitId" | "categoryId" | "description" | "createdAt"> {
  discarded: TicketDiscard;
}

export const MIN_DISCARD_REASON = 5;
export const MAX_DISCARD_REASON = 500;

/** Solo el Coordinador elimina y restaura requerimientos (la base de datos lo exige también). */
export function canDiscardTickets(user: Pick<User, "role"> | null | undefined): boolean {
  return user?.role === "ADMIN";
}

/** El correlativo escrito a mano corresponde al requerimiento (sin distinguir mayúsculas ni espacios al borde). */
export function folioMatches(typed: string, folio: string): boolean {
  return typed.trim().toUpperCase() === folio.toUpperCase();
}

/** Quita del estado los requerimientos eliminados y su historial. */
export function withoutDiscarded<S extends { tickets: Ticket[]; statusHistory: TicketStatusHistory[] }>(state: S): S {
  const hidden = new Set(state.tickets.filter((ticket) => ticket.discarded).map((ticket) => ticket.id));
  if (hidden.size === 0) return state;
  return {
    ...state,
    tickets: state.tickets.filter((ticket) => !hidden.has(ticket.id)),
    statusHistory: state.statusHistory.filter((entry) => !hidden.has(entry.ticketId)),
  };
}
