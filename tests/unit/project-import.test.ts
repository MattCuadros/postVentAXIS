import { describe, expect, it } from "vitest";
import { parseProjectSheet, projectTemplateSheets } from "@/lib/project-import";
import { parseRole } from "@/lib/user-import";
import { decideRoute } from "@/proxy";
import type { Zone } from "@/types/domain";

const zones: Zone[] = [
  { id: "z-centro", name: "Postventa Centro", code: "C" },
  { id: "z-sur", name: "Postventa Sur", code: "S" },
];

function sheet(values: Record<string, string>): unknown[][] {
  return [["Campo", "Valor", "Ayuda"], ...Object.entries(values).map(([label, value]) => [label, value, ""])];
}

const COMPLETE = {
  "Nombre de la obra": "Edificio Prueba",
  "Código de obra": "prb",
  "Tipo de obra": "Habitacional altura",
  Zona: "Centro",
  "Dirección": "Av. Siempre Viva 742",
  Comuna: "Santiago",
  "Ubicación": "-33.45, -70.66",
  "Fecha Recepción Provisoria": "15-08-2026",
};

describe("plantilla de obra nueva", () => {
  it("la plantilla trae las hojas Obra, Unidades e Instrucciones, con ejemplo válido", () => {
    const sheets = projectTemplateSheets();
    expect(sheets.obra[0]).toEqual(["Campo", "Valor", "Ayuda"]);
    expect(sheets.unidades[0][0]).toBe("Tipo");
    const parsed = parseProjectSheet(sheets.obra, zones, []);
    expect(parsed.errors).toEqual([]);
    expect(parsed.values.code).toBe("EJE");
  });

  it("lee los datos de la obra, normaliza código, tipo y zona", () => {
    const parsed = parseProjectSheet(sheet(COMPLETE), zones, []);
    expect(parsed.errors).toEqual([]);
    expect(parsed.values).toMatchObject({ code: "PRB", type: "HABITACIONAL_ALTURA", zoneId: "z-centro", provisionalDeliveryDate: "2026-08-15", municipalReceptionDate: null });
    expect(parsed.location).toEqual({ lat: -33.45, lng: -70.66 });
  });

  it("informa los datos faltantes o equivocados y el código repetido", () => {
    const parsed = parseProjectSheet(sheet({ ...COMPLETE, "Código de obra": "MIR", "Tipo de obra": "Castillo", Zona: "Norte", Comuna: "", "Fecha Recepción Provisoria": "32-13-2026" }), zones, [{ code: "MIR" }]);
    expect(parsed.errors).toEqual(expect.arrayContaining([
      "El código MIR ya lo usa otra obra.",
      'Tipo de obra "Castillo" no válido.',
      'Zona "Norte" no encontrada.',
      "Falta la comuna.",
      'Fecha Recepción Provisoria "32-13-2026" no válida: usa DD-MM-AAAA.',
    ]));
  });

  it("sin ubicación busca por dirección; con enlace corto lo resuelve el servidor", () => {
    expect(parseProjectSheet(sheet({ ...COMPLETE, "Ubicación": "" }), zones, []).locate).toBe("ADDRESS");
    expect(parseProjectSheet(sheet({ ...COMPLETE, "Ubicación": "https://maps.app.goo.gl/abc123" }), zones, []).locate).toBe("LINK");
    expect(parseProjectSheet(sheet({ ...COMPLETE, "Ubicación": "cerca del metro" }), zones, []).errors[0]).toMatch(/No reconocemos la ubicación/);
  });

  it("el representante es opcional, pero si viene debe tener teléfono o correo", () => {
    const ok = parseProjectSheet(sheet({ ...COMPLETE, "Representante: nombre": "Ana Ruiz", "Representante: correo": "ana@edificio.cl" }), zones, []);
    expect(ok.values.representative).toEqual({ name: "Ana Ruiz", role: null, phone: null, email: "ana@edificio.cl" });
    const bad = parseProjectSheet(sheet({ ...COMPLETE, "Representante: nombre": "Ana Ruiz" }), zones, []);
    expect(bad.errors[0]).toMatch(/^Representante:/);
  });
});

describe("perfil Gerente y Coordinador", () => {
  it("la planilla de usuarios reconoce Gerente, Coordinador y el nombre antiguo", () => {
    expect(parseRole("Gerente")).toBe("GERENTE");
    expect(parseRole("Coordinador")).toBe("ADMIN");
    expect(parseRole("Superadministrador")).toBe("ADMIN");
  });

  it("el Gerente solo entra a su sección", () => {
    expect(decideRoute("/gerencia/requerimientos", "u-gerente", "GERENTE", true)).toEqual({ action: "next" });
    expect(decideRoute("/admin", "u-gerente", "GERENTE", true)).toEqual({ action: "redirect", to: "/gerencia" });
    expect(decideRoute("/encargado", "u-gerente", "GERENTE", true)).toEqual({ action: "redirect", to: "/gerencia" });
    expect(decideRoute("/gerencia", "u-admin", "ADMIN", true)).toEqual({ action: "next" });
  });
});
