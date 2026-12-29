import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { PROJECT_TEMPLATE_URL } from "@/lib/project-import";
import { generateUnitRows, resolveUnitRows } from "@/lib/project-units";

const book = XLSX.read(readFileSync(join(process.cwd(), "public", PROJECT_TEMPLATE_URL)), { cellFormula: true });

/** La hoja «Obra» de la plantilla real con algunas celdas completadas. */
function obra(cells: Record<string, string | number>): unknown[][] {
  const sheet = { ...book.Sheets.Obra };
  for (const [ref, value] of Object.entries(cells)) sheet[ref] = { t: typeof value === "number" ? "n" : "s", v: value };
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true });
}
const list = (cells: Record<string, string | number>) => generateUnitRows(obra(cells)).rows.map((row) => [row.Tipo, row.Torre, row.Piso, row["Número"]].join("|"));

const ALTURA = { B4: "Habitacional en Altura (Edificios)", B15: 3, B22: 2, B23: 2, B24: 2 };

describe("unidades armadas desde la hoja «Obra»", () => {
  it("altura: torres, pisos desde el inicial, locales, espacios comunes y bodegas", () => {
    expect(list({ ...ALTURA, B26: 1, B25: 9, B27: "Si", B63: "Quincho", C63: -1, D63: "A", B85: "Si", B87: -1, C87: "B-009", D87: 2, B88: -2, C88: "001", D88: 1 })).toEqual([
      "Departamento|A|2|201", "Departamento|A|2|202", "Departamento|A|3|301", "Departamento|A|3|302",
      "Departamento|B|2|201", "Departamento|B|2|202", "Departamento|B|3|301", "Departamento|B|3|302",
      "Local||1|L1", "Espacio común|A|-1|Quincho", "Bodega||-1|B-009", "Bodega||-1|B-010", "Bodega||-2|001",
    ]);
  });

  it("extensión, mixto y detalle de recintos usan solo lo que corresponde a su tipo", () => {
    expect(list({ B4: "Habitacional en Extensión (Casas)", B25: 2, B22: 3, B26: 4 })).toEqual(["Casa|||1", "Casa|||2"]);
    expect(list({ ...ALTURA, B4: "Habitacional Mixto (Casas-Edificios-Locales Com)", B22: 1, B15: 2, B25: 1 })).toEqual(["Departamento|A|2|201", "Departamento|A|2|202", "Casa|||1"]);
    expect(list({ B4: "Oficinas", B30: "1203", C30: 12, B32: "1204" })).toEqual(["Oficina||12|1203", "Oficina|||1204"]);
    expect(list({ B4: "Institucional", B30: "Comedor", C30: 1, B27: "No", B63: "Hall", D87: 5, C87: "B-1" })).toEqual(["Recinto||1|Comedor"]);
  });

  it("sin configuración no arma nada, y una cantidad desmedida se rechaza", () => {
    expect(list({})).toEqual([]);
    expect(list({ B4: "Habitacional en Altura (Edificios)", B15: 5 })).toEqual([]);
    expect(generateUnitRows(obra({ ...ALTURA, B23: 100000 }))).toEqual({ rows: [], tooMany: true });
  });

  it("lo escrito en «Unidades» manda; si viene vacía se arma y conserva propietarios por posición", () => {
    const written = [{ Tipo: "Departamento", Torre: "Z", Piso: "9", "Número": "901" }];
    expect(resolveUnitRows(obra(ALTURA), written, [0])).toMatchObject({ rows: written, source: "HOJA" });
    const owner = { Tipo: "", Torre: "", Piso: "", "Número": "", "Correo propietario": "ana@correo.cl" };
    const resolved = resolveUnitRows(obra(ALTURA), [owner], [2]);
    expect(resolved.source).toBe("OBRA");
    expect(resolved.rows).toHaveLength(8);
    expect(resolved.rows[2]).toMatchObject({ "Número": "301", "Correo propietario": "ana@correo.cl" });
    expect(resolved.rows[0]).not.toHaveProperty("Correo propietario");
  });

  it("B18 no usa funciones exclusivas de Microsoft 365", () => {
    const formula = String(book.Sheets.Obra.B18.f);
    expect(formula).not.toMatch(/_xl|#/);
    expect(formula).toContain("B22");
  });
});
