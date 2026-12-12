import { describe, expect, it } from "vitest";
import { emptyRemoteIndex, planPromotion } from "@/data/remote";
import { createSeedState } from "@/data/store";

function stateWithRealAdmin() {
  const state = createSeedState();
  return { ...state, remote: { ...emptyRemoteIndex(), users: ["u-admin"] } };
}

describe("pasar una obra a datos reales", () => {
  it("envía la obra, sus unidades y sus propietarios como nuevos", () => {
    const state = stateWithRealAdmin();
    const { pending, summary } = planPromotion(state, "p-mirador");
    const unitIds = state.units.filter((unit) => unit.projectId === "p-mirador").map((unit) => unit.id);
    expect(pending?.payload.projects?.map((item) => item.id)).toEqual(["p-mirador"]);
    expect(pending?.payload.units?.map((item) => item.id).toSorted()).toEqual(unitIds.toSorted());
    const owners = state.units.filter((unit) => unit.projectId === "p-mirador").flatMap((unit) => (unit.ownerId ? [unit.ownerId] : []));
    expect(pending?.payload.users?.map((item) => item.id).toSorted()).toEqual([...new Set(owners)].toSorted());
    expect(summary.units).toBe(unitIds.length);
    expect(summary.owners).toBe(new Set(owners).size);
  });

  it("no envía personal ni equipos de ejemplo: esos requerimientos y responsables quedan en el navegador", () => {
    const state = stateWithRealAdmin();
    const { pending, summary } = planPromotion(state, "p-mirador");
    const sentUsers = (pending?.payload.users ?? []) as unknown as { role: string }[];
    expect(sentUsers.every((user) => user.role === "PROPIETARIO")).toBe(true);
    // Los requerimientos de ejemplo de Mirador los atendió un encargado de ejemplo.
    expect(summary.skippedTickets).toBeGreaterThan(0);
    expect(pending?.payload.tickets ?? []).toHaveLength(summary.tickets);
    expect(pending?.payload.unitResponsibles ?? []).toHaveLength(summary.responsibles);
  });

  it("no hace nada con una obra que ya es real o que no existe", () => {
    const state = stateWithRealAdmin();
    expect(planPromotion({ ...state, remote: { ...state.remote, projects: ["p-mirador"] } }, "p-mirador").pending).toBeNull();
    expect(planPromotion(state, "no-existe").pending).toBeNull();
  });
});
