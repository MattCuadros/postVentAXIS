import { describe, expect, it } from "vitest";
import { allowedUnitTypes, ownerLabel, unitFields } from "@/lib/project-types";

describe("project type rules", () => {
  it("exposes only the approved unit types for each project kind", () => {
    expect(allowedUnitTypes("HABITACIONAL_EXTENSION")).toEqual(["CASA", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("HABITACIONAL_ALTURA")).toEqual(["DEPARTAMENTO", "LOCAL", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("RETAIL")).toEqual(["LOCAL", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("OFICINAS")).toEqual(["OFICINA", "LOCAL", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("INSTITUCIONAL")).toEqual(["RECINTO", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("INDUSTRIAL")).toEqual(["RECINTO", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("URBANIZACION")).toEqual(["SECTOR", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("HABITACIONAL_MIXTO")).toEqual(["CASA", "DEPARTAMENTO", "LOCAL", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("OTRO")).toEqual(["RECINTO", "CASA", "DEPARTAMENTO", "LOCAL", "OFICINA", "SECTOR", "ESPACIO_COMUN"]);
  });

  it("defines owner-facing role labels and unit fields", () => {
    expect(ownerLabel("HABITACIONAL_EXTENSION")).toBe("Propietario");
    expect(ownerLabel("HABITACIONAL_ALTURA")).toBe("Propietario");
    expect(ownerLabel("HABITACIONAL_MIXTO")).toBe("Propietario");
    for (const type of ["RETAIL", "INSTITUCIONAL", "URBANIZACION", "OFICINAS", "INDUSTRIAL", "OTRO"] as const) {
      expect(ownerLabel(type)).toBe("Administrador");
    }
    expect(unitFields("CASA")).toEqual({ tower: false, floor: false, number: true, freeText: false });
    expect(unitFields("LOCAL")).toEqual({ tower: false, floor: true, number: true, freeText: false });
    expect(unitFields("RECINTO").freeText).toBe(true);
  });
});
