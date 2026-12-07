import { describe, expect, it } from "vitest";
import { createSeedState, reducer } from "@/data/store";
import { fieldErrors, projectDatesSchema } from "@/lib/schemas";

describe("fechas de recepción de toda la obra", () => {
  it("aplica la fecha a todas las unidades de la obra y no toca las de otras obras ni las otras fechas", () => {
    const state = createSeedState();
    const next = reducer(state, { type: "SET_PROJECT_UNIT_DATES", projectId: "p-mirador", changes: { municipalReceptionDate: "2026-06-30" } });
    const mirador = next.units.filter((unit) => unit.projectId === "p-mirador");
    expect(mirador.length).toBeGreaterThan(1);
    expect(mirador.every((unit) => unit.municipalReceptionDate === "2026-06-30")).toBe(true);
    for (const unit of mirador) {
      expect(unit.provisionalDeliveryDate).toBe(state.units.find((item) => item.id === unit.id)?.provisionalDeliveryDate);
      expect(unit.deliveryDate).toBe(state.units.find((item) => item.id === unit.id)?.deliveryDate);
    }
    const others = next.units.filter((unit) => unit.projectId !== "p-mirador");
    expect(others).toEqual(state.units.filter((unit) => unit.projectId !== "p-mirador"));
  });

  it("exige al menos una fecha válida", () => {
    expect(fieldErrors(projectDatesSchema.safeParse({ provisionalDeliveryDate: "", municipalReceptionDate: "" }).error!)).toEqual({ provisionalDeliveryDate: "Indica al menos una de las dos fechas." });
    expect(projectDatesSchema.safeParse({ provisionalDeliveryDate: "2026-02-30", municipalReceptionDate: "" }).success).toBe(false);
    expect(projectDatesSchema.safeParse({ provisionalDeliveryDate: "2026-05-29", municipalReceptionDate: "" }).success).toBe(true);
  });
});
