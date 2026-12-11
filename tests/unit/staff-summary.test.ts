import { describe, expect, it } from "vitest";
import { createSeedState } from "@/data/store";
import { agendaForDay, computeStaffSummary, LATEST_LIMIT, timelinePercent } from "@/lib/staff-summary";
import type { Ticket } from "@/types/domain";

const base = createSeedState().tickets[0];

function ticket(id: string, createdAt: string, overrides: Partial<Ticket> = {}): Ticket {
  return {
    ...base,
    id,
    folio: `ORO-${id}-C`,
    createdAt,
    status: "INGRESADO",
    visitDate: null,
    visitTime: null,
    scheduledDate: null,
    scheduledTime: null,
    ...overrides,
  };
}

describe("computeStaffSummary", () => {
  const now = new Date("2026-12-11T15:00:00.000Z");
  const tickets = [
    ticket("0001", "2026-09-30T12:00:00.000Z", { status: "EN_REVISION" }),
    ticket("0002", "2026-09-01T12:00:00.000Z", { status: "CERRADO" }),
    ticket("0003", "2026-12-07T12:00:00.000Z", { status: "EN_RECEPCION" }),
    ticket("0004", "2026-12-10T12:00:00.000Z"),
    ticket("0005", "2026-12-11T12:00:00.000Z"),
    ticket("0006", "2026-11-01T12:00:00.000Z", { status: "NO_PROCEDE" }),
  ];

  it("cuenta abiertos, por revisar, esperando conformidad e ingresados de la semana", () => {
    const summary = computeStaffSummary(tickets, now);
    expect(summary).toMatchObject({ open: 4, toReview: 2, awaitingConformity: 1, newThisWeek: 3 });
  });

  it("lista los últimos ingresados, del más nuevo al más antiguo", () => {
    const summary = computeStaffSummary(tickets, now);
    expect(summary.latest.map((item) => item.id)).toEqual(["0005", "0004", "0003", "0006"].slice(0, LATEST_LIMIT));
  });

  it("encuentra el abierto más antiguo, sin contar cerrados ni 'No procede'", () => {
    expect(computeStaffSummary(tickets, now).oldestOpen?.id).toBe("0001");
    expect(computeStaffSummary([tickets[1], tickets[5]], now).oldestOpen).toBeNull();
  });
});

describe("agendaForDay", () => {
  it("deja solo lo de hoy, con los de todo el día primero y luego por hora", () => {
    const agenda = agendaForDay(
      [
        ticket("0001", "2026-12-01T12:00:00.000Z", { status: "PROGRAMADO", scheduledDate: "2026-12-11", scheduledTime: "15:00" }),
        ticket("0002", "2026-12-01T12:00:00.000Z", { status: "EN_REVISION", visitDate: "2026-12-11", visitTime: "09:30" }),
        ticket("0003", "2026-12-01T12:00:00.000Z", { status: "EN_REVISION", visitDate: "2026-12-11", visitTime: null }),
        ticket("0004", "2026-12-01T12:00:00.000Z", { status: "EN_REVISION", visitDate: "2026-12-12", visitTime: "08:00" }),
      ],
      "2026-12-11",
    );
    expect(agenda.map((item) => `${item.ticket.id}:${item.kind}`)).toEqual(["0003:VISITA", "0002:VISITA", "0001:TRABAJO"]);
  });
});

describe("timelinePercent", () => {
  it("ubica la hora dentro de la jornada y la acota a sus bordes", () => {
    expect(timelinePercent("13:00", 8, 18)).toBe(50);
    expect(timelinePercent("07:00", 8, 18)).toBe(0);
    expect(timelinePercent("19:30", 8, 18)).toBe(100);
  });
});
