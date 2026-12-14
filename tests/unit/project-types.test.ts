import { describe, expect, it } from "vitest";
import { allowedUnitTypes, ownerLabel, unitFields } from "@/lib/project-types";
import { approvalForNewProject, canEditProject, withoutUnapprovedProjects } from "@/lib/project-approval";

describe("project type rules", () => {
  it("exposes only the approved unit types for each project kind", () => {
    expect(allowedUnitTypes("HABITACIONAL_EXTENSION")).toEqual(["CASA", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("HABITACIONAL_ALTURA")).toEqual(["DEPARTAMENTO", "LOCAL", "BODEGA", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("RETAIL")).toEqual(["LOCAL", "BODEGA", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("OFICINAS")).toEqual(["OFICINA", "LOCAL", "BODEGA", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("INSTITUCIONAL")).toEqual(["RECINTO", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("INDUSTRIAL")).toEqual(["RECINTO", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("URBANIZACION")).toEqual(["SECTOR", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("HABITACIONAL_MIXTO")).toEqual(["CASA", "DEPARTAMENTO", "LOCAL", "BODEGA", "ESPACIO_COMUN"]);
    expect(allowedUnitTypes("OTRO")).toEqual(["RECINTO", "CASA", "DEPARTAMENTO", "LOCAL", "OFICINA", "SECTOR", "BODEGA", "ESPACIO_COMUN"]);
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
    expect(unitFields("BODEGA")).toEqual({ tower: true, floor: true, number: true, freeText: false });
  });
});

describe("validación de obras", () => {
  const chief = { id: "u-enc", role: "ENCARGADO" as const, zoneIds: ["z-centro"] };
  it("la obra de un Jefe PostVenta queda pendiente; la del Coordinador, aprobada", () => {
    expect(approvalForNewProject({ id: "u-admin", role: "ADMIN" })).toEqual({});
    expect(approvalForNewProject(chief)).toEqual({ approvalStatus: "PENDIENTE", requestedById: "u-enc", rejectionReason: null });
  });
  it("el Jefe PostVenta edita solo obras sin aprobar de sus zonas; el Coordinador, todas", () => {
    expect(canEditProject(chief, { zoneId: "z-centro", approvalStatus: "PENDIENTE" })).toBe(true);
    expect(canEditProject(chief, { zoneId: "z-centro", approvalStatus: null })).toBe(false);
    expect(canEditProject(chief, { zoneId: "z-sur", approvalStatus: "RECHAZADA" })).toBe(false);
    expect(canEditProject({ role: "ADMIN", zoneIds: [] }, { zoneId: "z-sur", approvalStatus: null })).toBe(true);
  });
  it("oculta las obras sin aprobar con sus unidades y requerimientos", () => {
    const state = {
      projects: [{ id: "p1", approvalStatus: "PENDIENTE" as const }, { id: "p2" }] as never[],
      units: [{ id: "u1", projectId: "p1" }, { id: "u2", projectId: "p2" }],
      unitResponsibles: [{ unitId: "u1" }],
      tickets: [{ id: "t1", unitId: "u1" }, { id: "t2", unitId: "u2" }],
      statusHistory: [{ ticketId: "t1" }, { ticketId: "t2" }],
    };
    const visible = withoutUnapprovedProjects(state);
    expect(visible.units.map((unit) => unit.id)).toEqual(["u2"]);
    expect(visible.tickets.map((ticket) => ticket.id)).toEqual(["t2"]);
    expect(visible.unitResponsibles).toEqual([]);
    expect(visible.statusHistory).toEqual([{ ticketId: "t2" }]);
  });
});
