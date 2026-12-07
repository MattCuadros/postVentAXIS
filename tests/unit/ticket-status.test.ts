import { describe, expect, it } from "vitest";
import { availableTransitions, canTransition, MAIN_FLOW, requiresOwnerAction, TRANSITIONS } from "@/lib/ticket-status";

describe("ticket status flow", () => {
  it("ordena la visita inspectiva antes de asignar el equipo", () => {
    expect(MAIN_FLOW).toEqual([
      "INGRESADO",
      "EN_REVISION",
      "VISITA_INSPECTIVA",
      "ASIGNADO",
      "PROGRAMADO",
      "EN_EJECUCION",
      "EN_RECEPCION",
      "CERRADO",
    ]);
  });

  it("permite registrar la visita, asignar el equipo y programar el trabajo en orden", () => {
    expect(canTransition("EN_REVISION", "VISITA_INSPECTIVA", "ENCARGADO")).toBe(true);
    expect(canTransition("VISITA_INSPECTIVA", "ASIGNADO", "ENCARGADO")).toBe(true);
    expect(canTransition("ASIGNADO", "PROGRAMADO", "ENCARGADO")).toBe(true);
    expect(canTransition("EN_REVISION", "NO_PROCEDE", "ENCARGADO")).toBe(true);
    expect(canTransition("VISITA_INSPECTIVA", "NO_PROCEDE", "ENCARGADO")).toBe(true);
  });

  it("no permite asignar antes de la visita ni registrar visita después de asignar", () => {
    expect(canTransition("EN_REVISION", "ASIGNADO", "ENCARGADO")).toBe(false);
    expect(canTransition("ASIGNADO", "VISITA_INSPECTIVA", "ENCARGADO")).toBe(false);
    expect(TRANSITIONS.ASIGNADO).toHaveLength(1);
    expect(TRANSITIONS.ASIGNADO[0].to).toBe("PROGRAMADO");
  });

  it("el superadministrador registra la respuesta del propietario; el encargado no", () => {
    expect(availableTransitions("EN_RECEPCION", "ADMIN").map((t) => [t.to, t.requiresComment])).toEqual([
      ["CERRADO", true],
      ["PROGRAMADO", true],
    ]);
    expect(canTransition("EN_RECEPCION", "CERRADO", "ENCARGADO")).toBe(false);
    expect(canTransition("EN_RECEPCION", "CERRADO", "PROPIETARIO")).toBe(true);
    expect(requiresOwnerAction("EN_RECEPCION")).toBe(true);
  });

  it("el superadministrador puede todo lo que hace el encargado", () => {
    for (const [from, transitions] of Object.entries(TRANSITIONS)) {
      for (const transition of transitions.filter((t) => t.roles.includes("ENCARGADO"))) {
        expect(canTransition(from as keyof typeof TRANSITIONS, transition.to, "ADMIN")).toBe(true);
      }
    }
  });
});
