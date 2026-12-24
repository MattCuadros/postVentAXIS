import { describe, expect, it } from "vitest";
import { createSeedState, reducer } from "@/data/store";
import { folioMatches, withoutDiscarded } from "@/lib/discarded-tickets";
import { nextFolio } from "@/lib/folio";

const at = "2026-12-24T12:00:00.000Z";
const seed = createSeedState();
const admin = seed.users.find((user) => user.role === "ADMIN")!;
const jefe = seed.users.find((user) => user.role === "ENCARGADO")!;
const ticket = seed.tickets[0];
const discard = (actorId = admin.id, reason = "Duplicado") => reducer(seed, { type: "DISCARD_TICKET", ticketId: ticket.id, actorId, reason, at });

describe("requerimientos mal ingresados", () => {
  it("el eliminado sale de los requerimientos y del historial visibles, y se puede restaurar", () => {
    const state = discard();
    const visible = withoutDiscarded(state);
    expect(visible.tickets).toHaveLength(seed.tickets.length - 1);
    expect(visible.tickets.some((item) => item.id === ticket.id)).toBe(false);
    expect(visible.statusHistory.some((entry) => entry.ticketId === ticket.id)).toBe(false);
    const restored = reducer(state, { type: "RESTORE_TICKET", ticketId: ticket.id, actorId: admin.id });
    expect(withoutDiscarded(restored).tickets.find((item) => item.id === ticket.id)).toMatchObject({ folio: ticket.folio, status: ticket.status });
  });

  it("solo el Coordinador elimina, con motivo, y una sola vez", () => {
    expect(() => discard(jefe.id)).toThrow();
    expect(() => discard(admin.id, "  x ")).toThrow();
    expect(() => reducer(discard(), { type: "DISCARD_TICKET", ticketId: ticket.id, actorId: admin.id, reason: "Duplicado", at })).toThrow();
    expect(() => reducer(discard(), { type: "RESTORE_TICKET", ticketId: ticket.id, actorId: jefe.id })).toThrow();
  });

  it("el correlativo eliminado no se vuelve a usar", () => {
    const unit = seed.units.find((item) => item.id === ticket.unitId)!;
    const project = seed.projects.find((item) => item.id === unit.projectId)!;
    const zone = seed.zones.find((item) => item.id === project.zoneId)!;
    expect(nextFolio(discard().tickets, seed.units, project, zone)).toBe(nextFolio(seed.tickets, seed.units, project, zone));
  });

  it("compara el correlativo sin distinguir mayúsculas, pero completo", () => {
    expect(folioMatches(" oro-0037-c ", "ORO-0037-C")).toBe(true);
    expect(folioMatches("0037", "ORO-0037-C")).toBe(false);
    expect(folioMatches("", "ORO-0037-C")).toBe(false);
  });
});
