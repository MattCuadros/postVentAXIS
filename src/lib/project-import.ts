import { looksLikeMapsShortLink, parseCoordinates } from "@/lib/geo";
import { PROJECT_TYPES, PROJECT_TYPE_LABEL } from "@/lib/project-types";
import { representativeSchema } from "@/lib/schemas";
import { normalize, parseSheetDate } from "@/lib/sheet";
import type { GeoPoint, Project, ProjectRepresentative, ProjectType, Zone } from "@/types/domain";

/**
 * Plantilla Excel para crear una obra completa: hoja «Obra» (un dato por fila: campo en la columna A,
 * valor en la B; las filas que no son campos, como la configuración que genera las unidades, se ignoran)
 * y hoja «Unidades» (las mismas columnas que la plantilla de unidades).
 */
export const PROJECT_FIELDS = [
  { key: "name", label: "Nombre de la obra" },
  { key: "code", label: "Código de obra" },
  { key: "type", label: "Tipo de obra" },
  { key: "zone", label: "Zona" },
  { key: "address", label: "Dirección" },
  { key: "commune", label: "Comuna" },
  { key: "location", label: "Ubicación" },
  { key: "provisional", label: "Fecha Recepción Provisoria" },
  { key: "municipal", label: "Fecha Recepción Final Municipal" },
  { key: "repName", label: "Representante: nombre" },
  { key: "repRole", label: "Representante: cargo" },
  { key: "repPhone", label: "Representante: teléfono" },
  { key: "repEmail", label: "Representante: correo" },
] as const;

type FieldKey = (typeof PROJECT_FIELDS)[number]["key"];

/** Plantilla oficial (formato Axis, con listas desplegables y generador de unidades), servida como archivo estático. */
export const PROJECT_TEMPLATE_URL = "/plantillas/plantilla-obra-nueva-postventaxis.xlsx";
export const PROJECT_TEMPLATE_FILENAME = "plantilla-obra-nueva-postventaxis.xlsx";

export interface ParsedProject {
  values: {
    name: string;
    code: string;
    type: ProjectType | null;
    zoneId: string;
    address: string;
    commune: string;
    /** Texto de ubicación tal como vino (coordenadas, enlace o vacío). */
    locationText: string;
    provisionalDeliveryDate: string | null;
    municipalReceptionDate: string | null;
    representative: ProjectRepresentative | null;
  };
  /** Coordenadas ya leídas; null si hay que buscarlas (enlace corto o dirección). */
  location: GeoPoint | null;
  /** Cómo resolver la ubicación cuando `location` es null. */
  locate: "LINK" | "ADDRESS" | null;
  errors: string[];
}

/** Tipos de la lista de la plantilla que la app todavía no maneja. */
const UNSUPPORTED_TYPES = ["habitacional mixto", "otro"];

/**
 * Acepta la etiqueta de la app («Habitacional altura»), la de la lista de la plantilla
 * («Habitacional en Altura (Edificios)») o el código («HABITACIONAL_ALTURA»).
 */
export function parseProjectType(text: string): ProjectType | null {
  const value = normalize(text)
    .replace(/\(.*?\)/g, " ")
    .replace(/[_\s]+/g, " ")
    .replace(/\ben\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return PROJECT_TYPES.find((type) => normalize(PROJECT_TYPE_LABEL[type]) === value || normalize(type).replace(/_/g, " ") === value) ?? null;
}

function unsupportedType(text: string): boolean {
  const value = normalize(text).replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
  return UNSUPPORTED_TYPES.includes(value);
}

function parseZone(text: string, zones: Zone[]): string {
  const value = normalize(text).replace(/^(postventa|zona)\s+/, "");
  if (!value) return "";
  return zones.find((zone) => {
    const name = normalize(zone.name).replace(/^(postventa|zona)\s+/, "");
    return name === value || normalize(zone.code) === value;
  })?.id ?? "";
}

/** Lee la hoja «Obra» (columna A = campo, B = valor) y valida los datos. */
export function parseProjectSheet(rows: unknown[][], zones: Zone[], projects: Pick<Project, "code">[]): ParsedProject {
  const byLabel = new Map<string, string>();
  for (const row of rows) {
    const label = normalize(String(row[0] ?? ""));
    const raw = row[1];
    const value = raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw ?? "").trim();
    if (label) byLabel.set(label, value);
  }
  const get = (key: FieldKey) => byLabel.get(normalize(PROJECT_FIELDS.find((field) => field.key === key)!.label)) ?? "";
  const errors: string[] = [];

  const name = get("name");
  const code = get("code").toUpperCase();
  const typeText = get("type");
  const type = parseProjectType(typeText);
  const zoneText = get("zone");
  const zoneId = parseZone(zoneText, zones);
  const address = get("address");
  const commune = get("commune");
  const locationText = get("location");

  if (name.length < 2) errors.push("Falta el nombre de la obra.");
  if (!/^[A-Z]{2,4}$/.test(code)) errors.push(code ? `Código "${code}" no válido: usa 2 a 4 letras mayúsculas.` : "Falta el código de obra.");
  else if (projects.some((project) => project.code === code)) errors.push(`El código ${code} ya lo usa otra obra.`);
  if (type === null) {
    errors.push(
      !typeText ? "Falta el tipo de obra."
      : unsupportedType(typeText) ? `El tipo de obra "${typeText}" todavía no existe en PostventAXIS. Elige otro tipo de la lista.`
      : `Tipo de obra "${typeText}" no válido.`,
    );
  }
  if (!zoneId) errors.push(zoneText ? `Zona "${zoneText}" no encontrada.` : "Falta la zona.");
  if (!address) errors.push("Falta la dirección.");
  if (!commune) errors.push("Falta la comuna.");

  let location: GeoPoint | null = null;
  let locate: ParsedProject["locate"] = null;
  if (locationText) {
    location = parseCoordinates(locationText);
    if (location === null) {
      if (looksLikeMapsShortLink(locationText)) locate = "LINK";
      else errors.push("No reconocemos la ubicación: usa coordenadas (-33.4489, -70.6693) o un enlace de Google Maps.");
    }
  } else if (address && commune) {
    locate = "ADDRESS";
  }

  const dateOf = (key: FieldKey, label: string) => {
    const text = get(key);
    if (!text) return null;
    const date = parseSheetDate(text);
    if (date === null) errors.push(`${label} "${text}" no válida: usa DD-MM-AAAA.`);
    return date;
  };
  const provisionalDeliveryDate = dateOf("provisional", "Fecha Recepción Provisoria");
  const municipalReceptionDate = dateOf("municipal", "Fecha Recepción Final Municipal");

  let representative: ProjectRepresentative | null = null;
  const rep = { name: get("repName"), role: get("repRole"), phone: get("repPhone"), email: get("repEmail") };
  if (rep.name || rep.role || rep.phone || rep.email) {
    const result = representativeSchema.safeParse(rep);
    if (result.success) representative = result.data;
    else errors.push(`Representante: ${result.error.issues[0]?.message ?? "datos no válidos."}`);
  }

  return {
    values: { name, code, type, zoneId, address, commune, locationText, provisionalDeliveryDate, municipalReceptionDate, representative },
    location,
    locate,
    errors,
  };
}
