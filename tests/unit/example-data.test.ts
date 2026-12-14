import { describe, expect, it } from "vitest";
import { emptyRemoteIndex } from "@/data/remote";
import { createSeedState } from "@/data/store";
import { exampleChecks, showsExamples, withoutExamples } from "@/lib/example-data";
import { computeZoneStats, DEFAULT_FILTERS } from "@/lib/zone-stats";
import type { Ticket } from "@/types/domain";

describe("datos de ejemplo", () => {
  const seed = createSeedState();
  const realTicket: Ticket = { ...seed.tickets[0], id: "t-real", folio: "REA-0001-C" };
  const remote = { ...emptyRemoteIndex(), tickets: ["t-real"], projects: ["p-real"], users: ["u-real"] };

  it("es de ejemplo todo lo que no vino de Supabase", () => {
    const checks = exampleChecks(remote);
    expect(seed.tickets.every((ticket) => checks.isExampleTicket(ticket))).toBe(true);
    expect(checks.isExampleTicket(realTicket)).toBe(false);
    expect(checks.isExampleProject("p-real")).toBe(false);
    expect(checks.isExampleProject(seed.projects[0].id)).toBe(true);
    expect(checks.isExampleUser("u-real")).toBe(false);
    // Sin sesión real no hay nada real.
    expect(exampleChecks(undefined).isExampleTicket(realTicket)).toBe(true);
  });

  it("las estadísticas cuentan solo casos reales, salvo que se pida incluir los de ejemplo", () => {
    const { ticketsForStats } = exampleChecks(remote);
    const all = [...seed.tickets, realTicket];
    expect(ticketsForStats(all, false).map((ticket) => ticket.id)).toEqual(["t-real"]);
    expect(ticketsForStats(all, true)).toHaveLength(all.length);
    const sources = { history: seed.statusHistory, units: seed.units, projects: seed.projects, categories: seed.categories, crews: seed.crews };
    const stats = computeZoneStats({ ...DEFAULT_FILTERS, period: "TODO" }, { ...sources, tickets: ticketsForStats(all, false) });
    expect(stats.ingresados).toBe(1);
  });
});

describe("ocultar los datos de ejemplo", () => {
  const seed = createSeedState();
  const ticket = seed.tickets[0];
  const unit = seed.units.find((item) => item.id === ticket.unitId)!;
  const remote = { ...emptyRemoteIndex(), tickets: [ticket.id], units: [unit.id], projects: [unit.projectId], users: ["u-admin", "u-real"] };
  const state = { ...seed, remote };

  it("con sesión real se ven solo los datos reales; zonas y orígenes se conservan", () => {
    const visible = withoutExamples(state);
    expect(visible.tickets.map((item) => item.id)).toEqual([ticket.id]);
    expect(visible.units.map((item) => item.id)).toEqual([unit.id]);
    expect(visible.projects.map((item) => item.id)).toEqual([unit.projectId]);
    expect(visible.statusHistory.every((entry) => entry.ticketId === ticket.id)).toBe(true);
    expect(visible.crews).toEqual([]);
    expect(visible.zones).toEqual(seed.zones);
    expect(visible.categories).toEqual(seed.categories);
  });

  it("solo el Coordinador con sesión real puede activarlos; en pruebas se ven siempre", () => {
    expect(showsExamples({ id: "u-real", role: "ENCARGADO" }, remote, true)).toBe(false);
    expect(showsExamples({ id: "u-admin", role: "ADMIN" }, remote, false)).toBe(false);
    expect(showsExamples({ id: "u-admin", role: "ADMIN" }, remote, true)).toBe(true);
    expect(showsExamples({ id: "u-prop-1", role: "PROPIETARIO" }, remote, false)).toBe(true);
    expect(showsExamples({ id: "u-admin", role: "ADMIN" }, undefined, false)).toBe(true);
    expect(showsExamples(null, remote, false)).toBe(true);
  });
});
