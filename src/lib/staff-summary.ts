import { buildAgenda, type AgendaItem } from "@/lib/calendar";
import { isClosed } from "@/lib/ticket-status";
import type { Ticket } from "@/types/domain";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Cuántos requerimientos recientes muestra el resumen de inicio. */
export const LATEST_LIMIT = 4;

export interface StaffSummary {
  /** Abiertos (ni cerrados ni "No procede"). */
  open: number;
  /** Ingresados, por revisar. */
  toReview: number;
  /** En recepción, esperando la conformidad del propietario o administrador. */
  awaitingConformity: number;
  /** Ingresados en los últimos 7 días (cualquier estado). */
  newThisWeek: number;
  /** Los últimos ingresados, del más nuevo al más antiguo. */
  latest: Ticket[];
  /** El requerimiento abierto más antiguo (por fecha de ingreso); null si no hay abiertos. */
  oldestOpen: Ticket | null;
}

/**
 * Resumen de la pantalla de inicio del Jefe PostVenta: cifras y requerimientos destacados.
 * Recibe los requerimientos que ya deben contar (sin los de ejemplo, salvo que se pidan).
 */
export function computeStaffSummary(tickets: Ticket[], now: Date = new Date()): StaffSummary {
  const weekAgo = now.getTime() - 7 * DAY_MS;
  const open = tickets.filter((ticket) => !isClosed(ticket.status));
  const byNewest = tickets.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  const oldestOpen = open.reduce<Ticket | null>(
    (oldest, ticket) => (oldest === null || ticket.createdAt < oldest.createdAt ? ticket : oldest),
    null,
  );

  return {
    open: open.length,
    toReview: tickets.filter((ticket) => ticket.status === "INGRESADO").length,
    awaitingConformity: tickets.filter((ticket) => ticket.status === "EN_RECEPCION").length,
    newThisWeek: tickets.filter((ticket) => new Date(ticket.createdAt).getTime() >= weekAgo).length,
    latest: byNewest.slice(0, LATEST_LIMIT),
    oldestOpen,
  };
}

/** Visitas y trabajos agendados para `today` (YYYY-MM-DD): primero los de todo el día, luego por hora. */
export function agendaForDay(tickets: Ticket[], today: string): AgendaItem[] {
  return buildAgenda(tickets, today)
    .filter((item) => item.date === today)
    .toSorted((a, b) => {
      if (a.time === b.time) return a.ticket.folio.localeCompare(b.ticket.folio);
      if (a.time === null) return -1;
      if (b.time === null) return 1;
      return a.time.localeCompare(b.time);
    });
}

/** Posición (0 a 100 %) de una hora "HH:mm" dentro de la franja `[startHour, endHour]`, acotada a sus bordes. */
export function timelinePercent(time: string, startHour: number, endHour: number): number {
  const [hours, minutes] = time.split(":").map(Number);
  const value = hours + minutes / 60;
  const percent = ((value - startHour) / (endHour - startHour)) * 100;
  return Math.min(100, Math.max(0, percent));
}
