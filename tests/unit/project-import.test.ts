import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { parseProjectSheet, parseProjectType, PROJECT_TEMPLATE_URL } from "@/lib/project-import";
import { validateUnitImport } from "@/lib/unit-import";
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
  it("la plantilla descargable viene limpia, con sus hojas y los campos que lee la app", () => {
    const book = XLSX.read(readFileSync(join(process.cwd(), "public", PROJECT_TEMPLATE_URL)));
    expect(book.SheetNames).toEqual(["Obra", "Unidades", "Instrucciones", "Listas", "Generador"]);
    const obra = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets.Obra, { header: 1, defval: "" });
    const parsed = parseProjectSheet(obra, zones, []);
    expect(parsed.values).toMatchObject({ name: "", code: "", type: null, zoneId: "", address: "", commune: "" });
    expect(parsed.errors).toEqual(expect.arrayContaining(["Falta el nombre de la obra.", "Falta el tipo de obra.", "Falta la zona."]));
    const unidades = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets.Unidades, { defval: "" });
    expect(unidades.filter((row) => String(row.Tipo ?? "") !== "")).toEqual([]);
    const listas = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets.Listas, { header: 1, defval: "" });
    const types = listas.slice(1).map((row) => String(row[0])).filter(Boolean);
    expect(types).toHaveLength(9);
    expect(types.filter((type) => parseProjectType(type) === null)).toEqual([]);
  });

  it("la plantilla pregunta por bodegas (piso y código de la primera) y las genera como unidades", () => {
    const book = XLSX.read(readFileSync(join(process.cwd(), "public", PROJECT_TEMPLATE_URL)), { cellFormula: true });
    const obra = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets.Obra, { header: 1, defval: "" });
    const labels = obra.map((row) => String(row[0] ?? ""));
    expect(labels).toEqual(expect.arrayContaining(["BODEGAS", "¿Tiene bodegas?", "Tramo"]));
    const header = obra.find((row) => row[0] === "Tramo")!;
    expect(header.slice(1, 4)).toEqual(["Piso", "Código de la primera bodega", "Cantidad de bodegas"]);
    expect(String(book.Sheets.Generador.Z3?.f ?? "")).toContain("Obra!$C$87");
    expect(String(book.Sheets.Unidades.A2?.f ?? "")).toContain("Generador!Z3");
  });

  it("acepta los tipos y zonas de las listas de la plantilla", () => {
    expect(parseProjectType("Habitacional en Extensión (Casas)")).toBe("HABITACIONAL_EXTENSION");
    expect(parseProjectType("Habitacional en Altura (Edificios)")).toBe("HABITACIONAL_ALTURA");
    expect(parseProjectType("Institucional")).toBe("INSTITUCIONAL");
    expect(parseProjectType("HABITACIONAL_ALTURA")).toBe("HABITACIONAL_ALTURA");
    expect(parseProjectType("Otro")).toBe("OTRO");
    const parsed = parseProjectSheet(sheet({ ...COMPLETE, "Tipo de obra": "Habitacional Mixto (Casas-Edificios-Locales Com)", Zona: "PostVenta Sur", "Cantidad Pisos": "4" }), zones, []);
    expect(parsed.errors).toEqual([]);
    expect(parsed.values).toMatchObject({ type: "HABITACIONAL_MIXTO", zoneId: "z-sur" });
  });

  it("obra mixta: casas con dirección propia, departamentos por bloque y locales", () => {
    const rows = validateUnitImport([
      { Tipo: "Casa", "Número": "12", "Dirección": "Los Aromos 1450" },
      { Tipo: "Departamento", Torre: "B", Piso: "3", "Número": "301", "Dirección": "No aplica" },
      { Tipo: "Local", Piso: "1", "Número": "L2", "Dirección": "Av. Central 220, local 2" },
      { Tipo: "Recinto", "Número": "Sala eléctrica" },
    ], [], [], "HABITACIONAL_MIXTO", "Propietario");
    expect(rows[0].unit).toMatchObject({ type: "CASA", number: "12", address: "Los Aromos 1450" });
    expect(rows[1].unit).toMatchObject({ type: "DEPARTAMENTO", tower: "B", floor: 3 });
    expect(rows[1].unit).not.toHaveProperty("address");
    expect(rows[2].unit).toMatchObject({ type: "LOCAL", address: "Av. Central 220, local 2" });
    expect(rows[3].errors[0]).toMatch(/no admite unidades de tipo Recinto/);
    const otro = validateUnitImport([{ Tipo: "Recinto", "Número": "Sala eléctrica" }, { Tipo: "Sector", "Número": "Tramo 1" }], [], [], "OTRO", "Administrador");
    expect(otro.map((row) => row.errors)).toEqual([[], []]);
  });

  it("recintos con el mismo nombre en pisos distintos no se toman como repetidos", () => {
    const rows = validateUnitImport([
      { Tipo: "Recinto", Torre: "", Piso: "1", "Número": "Comedor" },
      { Tipo: "Recinto", Torre: "", Piso: "2", "Número": "Comedor" },
      { Tipo: "Recinto", Torre: "", Piso: "2", "Número": "Comedor" },
      { Tipo: "Espacio común", Torre: "", Piso: "1", "Número": "Hall Acceso" },
    ], [], [], "INSTITUCIONAL", "Administrador");
    expect(rows.map((row) => row.label)).toEqual(["Recinto Comedor (piso 1)", "Recinto Comedor (piso 2)", "Recinto Comedor (piso 2)", "Espacio común: Hall Acceso (piso 1)"]);
    expect(rows.map((row) => row.errors)).toEqual([[], [], ["Unidad repetida en el archivo."], []]);
    expect(rows[1].unit).toMatchObject({ type: "RECINTO", floor: 2, number: "Comedor" });
  });

  it("lee los datos de la obra, normaliza código, tipo y zona", () => {
    const parsed = parseProjectSheet(sheet(COMPLETE), zones, []);
    expect(parsed.errors).toEqual([]);
    expect(parsed.values).toMatchObject({ code: "PRB", type: "HABITACIONAL_ALTURA", zoneId: "z-centro", provisionalDeliveryDate: "2026-08-15", municipalReceptionDate: null });
    expect(parsed.location).toEqual({ lat: -33.45, lng: -70.66 });
  });

  it("acepta números en el código para distinguir etapas (CDL2), siempre empezando con letra", () => {
    const stage = parseProjectSheet(sheet({ ...COMPLETE, "Código de obra": "cdl2" }), zones, [{ code: "CDL" }]);
    expect(stage.errors).toEqual([]);
    expect(stage.values.code).toBe("CDL2");
    expect(parseProjectSheet(sheet({ ...COMPLETE, "Código de obra": "2CDL" }), zones, []).errors[0]).toMatch(/no válido/);
    expect(parseProjectSheet(sheet({ ...COMPLETE, "Código de obra": "CDL22" }), zones, []).errors[0]).toMatch(/no válido/);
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
