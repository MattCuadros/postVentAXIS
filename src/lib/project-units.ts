/**
 * Arma las unidades de una obra nueva desde la configuración de la hoja «Obra» de la plantilla, con las
 * mismas reglas que la hoja «Generador». Esa hoja usa funciones que solo tiene Microsoft 365 (APILARV,
 * APILARH): en Excel 2016, 2019 o 2021 da #¿NOMBRE? y «Unidades» llega sin filas. Puro: no lee archivos.
 */
import { parseProjectType } from "@/lib/project-import";
import { normalize, type SheetRow } from "@/lib/sheet";
import type { ProjectType } from "@/types/domain";

/** Tope de seguridad: una cantidad mal escrita no debe congelar el navegador. */
export const MAX_GENERATED_UNITS = 5000;

const TOWER_TYPES: ProjectType[] = ["HABITACIONAL_ALTURA", "HABITACIONAL_MIXTO"];
const HOUSE_TYPES: ProjectType[] = ["HABITACIONAL_EXTENSION", "HABITACIONAL_MIXTO"];
/** Tipo de cada fila de «Detalle de recintos» (columna C de la hoja «Listas»). */
const ROOM_LABEL: Partial<Record<ProjectType, string>> = { RETAIL: "Local", URBANIZACION: "Sector", OFICINAS: "Oficina" };

const text = (value: unknown) => String(value ?? "").trim();

function count(value: unknown): number {
  const number = Number(text(value));
  return Number.isFinite(number) ? Math.floor(number) : 0;
}

/** 0 → A, 25 → Z, 26 → AA. */
function towerName(index: number): string {
  return (index >= 26 ? towerName(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + (index % 26));
}

export interface GeneratedUnits {
  rows: SheetRow[];
  /** La configuración pide más de `MAX_GENERATED_UNITS`: no se genera nada. */
  tooMany: boolean;
}

export function generateUnitRows(obra: unknown[][]): GeneratedUnits {
  const labels = obra.map((row) => normalize(text(row[0])));
  const valueOf = (label: string) => obra[labels.indexOf(normalize(label))]?.[1];
  const isYes = (label: string) => normalize(text(valueOf(label))) === "si";
  /** Filas numeradas (1, 2, 3…) de la tabla que empieza con ese título. */
  const tableAfter = (title: string): unknown[][] => {
    const start = labels.findIndex((label) => label.startsWith(normalize(title)));
    if (start < 0) return [];
    const isNumbered = (label: string) => /^\d+$/.test(label);
    const first = labels.findIndex((label, index) => index > start && isNumbered(label));
    if (first < 0) return [];
    const end = labels.findIndex((label, index) => index > first && !isNumbered(label));
    return obra.slice(first, end < 0 ? undefined : end);
  };

  const type = parseProjectType(text(valueOf("Tipo de obra")));
  if (type === null) return { rows: [], tooMany: false };

  const hasTowers = TOWER_TYPES.includes(type);
  const hasHouses = HOUSE_TYPES.includes(type);
  const towers = hasTowers ? count(valueOf("Cantidad de bloques / torres")) : 0;
  const perFloor = hasTowers ? count(valueOf("Departamentos por piso (en cada bloque)")) : 0;
  const firstFloor = count(valueOf("Piso inicial de departamentos"));
  const floors = count(valueOf("Cantidad Pisos")) - firstFloor + 1;
  const apartments = towers >= 1 && perFloor >= 1 && floors >= 1 ? towers * perFloor * floors : 0;
  const houses = hasHouses ? Math.max(0, count(valueOf("Cantidad de casas"))) : 0;
  const shops = hasTowers ? Math.max(0, count(valueOf("Cantidad de locales comerciales"))) : 0;
  const storage = isYes("¿Tiene bodegas?") ? tableAfter("BODEGAS") : [];
  const storageTotal = storage.reduce((sum, row) => sum + Math.max(0, count(row[3])), 0);
  if (apartments + houses + shops + storageTotal > MAX_GENERATED_UNITS) return { rows: [], tooMany: true };

  const rows: SheetRow[] = [];
  const add = (unitType: string, tower: string, floor: string, number: string) => rows.push({ Tipo: unitType, Torre: tower, Piso: floor, Número: number });

  if (apartments > 0) {
    for (let tower = 0; tower < towers; tower += 1) {
      for (let floor = firstFloor; floor < firstFloor + floors; floor += 1) {
        for (let door = 1; door <= perFloor; door += 1) add("Departamento", towerName(tower), String(floor), String(floor * 100 + door));
      }
    }
  }
  for (let house = 1; house <= houses; house += 1) add("Casa", "", "", String(house));
  for (let shop = 1; shop <= shops; shop += 1) add("Local", "", "1", `L${shop}`);
  if (!hasTowers && !hasHouses) {
    for (const row of tableAfter("DETALLE DE RECINTOS")) {
      if (text(row[1])) add(ROOM_LABEL[type] ?? "Recinto", "", text(row[2]), text(row[1]));
    }
  }
  if (isYes("¿Tiene Espacios comunes (EECC)?")) {
    for (const row of tableAfter("ESPACIOS COMUNES")) {
      if (text(row[1])) add("Espacio común", text(row[3]), text(row[2]), text(row[1]));
    }
  }
  for (const row of storage) {
    const [, prefix, digits] = /^(.*?)(\d+)$/.exec(text(row[2])) ?? [];
    if (digits === undefined) continue;
    for (let index = 0; index < count(row[3]); index += 1) {
      add("Bodega", "", text(row[1]), prefix + String(Number(digits) + index).padStart(digits.length, "0"));
    }
  }
  return { rows, tooMany: false };
}

export interface ResolvedUnits extends GeneratedUnits {
  /** HOJA: filas de «Unidades»; OBRA: armadas aquí con la configuración. */
  source: "HOJA" | "OBRA";
}

const UNIT_COLUMNS = ["Tipo", "Torre", "Piso", "Número"];

/**
 * Lo escrito en «Unidades» manda. Si no trae ninguna unidad (fórmulas sin calcular o con error), se arma
 * desde «Obra» y se conservan, por posición, las fechas y propietarios que se hayan puesto en esas filas.
 * `positions[i]` = lugar de `sheetRows[i]` en la hoja (0 = primera fila bajo el encabezado).
 */
export function resolveUnitRows(obra: unknown[][], sheetRows: SheetRow[], positions: number[]): ResolvedUnits {
  const hasUnits = sheetRows.some((row) => UNIT_COLUMNS.some((column) => text(row[column]) !== ""));
  if (hasUnits) return { rows: sheetRows, source: "HOJA", tooMany: false };
  const generated = generateUnitRows(obra);
  if (generated.rows.length === 0) return { rows: sheetRows, source: "HOJA", tooMany: generated.tooMany };
  const rows = [...generated.rows];
  sheetRows.forEach((extra, index) => {
    const position = positions[index] ?? index;
    if (position < generated.rows.length) rows[position] = { ...extra, ...generated.rows[position] };
    else rows.push(extra);
  });
  return { rows, source: "OBRA", tooMany: false };
}
