import { looksLikeMapsShortLink, parseCoordinates } from "@/lib/geo";
import { PROJECT_TYPES, PROJECT_TYPE_LABEL, UNIT_TYPE_LABEL, allowedUnitTypes } from "@/lib/project-types";
import { representativeSchema } from "@/lib/schemas";
import { normalize, parseSheetDate } from "@/lib/sheet";
import { UNIT_TEMPLATE_HEADERS } from "@/lib/unit-import";
import type { GeoPoint, Project, ProjectRepresentative, ProjectType, Zone } from "@/types/domain";

/**
 * Plantilla Excel para crear una obra completa: hoja «Obra» (un dato por fila: campo en la columna A,
 * valor en la B) y hoja «Unidades» (las mismas columnas que la plantilla de unidades).
 */
export const PROJECT_FIELDS = [
  { key: "name", label: "Nombre de la obra", hint: "Ej.: Edificio Mirador Central", required: true },
  { key: "code", label: "Código de obra", hint: "2 a 4 letras mayúsculas, único (va en el folio). Ej.: MIR", required: true },
  { key: "type", label: "Tipo de obra", hint: PROJECT_TYPES.map((type) => PROJECT_TYPE_LABEL[type]).join(" / "), required: true },
  { key: "zone", label: "Zona", hint: "Postventa Centro / Postventa Sur / Postventa Austral", required: true },
  { key: "address", label: "Dirección", hint: "Calle y número", required: true },
  { key: "commune", label: "Comuna", hint: "", required: true },
  { key: "location", label: "Ubicación", hint: "Coordenadas o enlace de Google Maps. Vacía: se busca con Dirección + Comuna", required: false },
  { key: "provisional", label: "Fecha Recepción Provisoria", hint: "DD-MM-AAAA. Se aplica a todas las unidades sin fecha", required: false },
  { key: "municipal", label: "Fecha Recepción Final Municipal", hint: "DD-MM-AAAA. Se aplica a todas las unidades sin fecha", required: false },
  { key: "repName", label: "Representante: nombre", hint: "Opcional. Administración del edificio o comité", required: false },
  { key: "repRole", label: "Representante: cargo", hint: "Opcional", required: false },
  { key: "repPhone", label: "Representante: teléfono", hint: "Opcional. +56 9 1234 5678", required: false },
  { key: "repEmail", label: "Representante: correo", hint: "Opcional", required: false },
] as const;

type FieldKey = (typeof PROJECT_FIELDS)[number]["key"];

export const PROJECT_TEMPLATE_EXAMPLE: Record<FieldKey, string> = {
  name: "Edificio Ejemplo",
  code: "EJE",
  type: PROJECT_TYPE_LABEL.HABITACIONAL_ALTURA,
  zone: "Postventa Centro",
  address: "Av. Ejemplo 1234",
  commune: "Santiago",
  location: "-33.4489, -70.6693",
  provisional: "15-08-2026",
  municipal: "01-09-2026",
  repName: "",
  repRole: "",
  repPhone: "",
  repEmail: "",
};

/** Filas de las tres hojas de la plantilla (la interfaz las escribe en un .xlsx). */
export function projectTemplateSheets(): { obra: string[][]; unidades: string[][]; instrucciones: string[][] } {
  return {
    obra: [["Campo", "Valor", "Ayuda"], ...PROJECT_FIELDS.map((field) => [field.label, PROJECT_TEMPLATE_EXAMPLE[field.key], `${field.required ? "Obligatorio. " : ""}${field.hint}`])],
    unidades: [
      [...UNIT_TEMPLATE_HEADERS],
      ["Departamento", "A", "1", "101", "15-10-2026", "", "", "mgonzalez@correo.cl", "María González", "+56 9 1234 5678"],
      ["Departamento", "A", "1", "102", "", "", "", "", "", ""],
      ["Espacio común", "", "-1", "Quincho junto a la piscina", "", "", "", "", "", ""],
    ],
    instrucciones: [
      ["Cómo cargar una obra nueva en PostventAXIS"],
      ["1. Hoja «Obra»: completa la columna Valor (reemplaza el ejemplo). Los campos obligatorios están indicados en Ayuda."],
      ["2. Hoja «Unidades»: una fila por unidad. Tipo según la obra: " + PROJECT_TYPES.map((type) => `${PROJECT_TYPE_LABEL[type]}: ${allowedUnitTypes(type).map((unit) => UNIT_TYPE_LABEL[unit]).join(", ")}`).join(" · ")],
      ["3. Propietario (o administrador en obras no habitacionales) es opcional: si falta, la unidad queda sin propietario y se completa después."],
      ["4. Fechas en formato DD-MM-AAAA. Las de la hoja Obra se aplican a las unidades que no traen la suya."],
      ["5. Guarda el archivo y cárgalo en Obras y unidades › Cargar obra desde plantilla. Antes de crear verás un resumen con los errores por fila."],
    ],
  };
}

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

function parseProjectType(text: string): ProjectType | null {
  const value = normalize(text).replace(/[_\s]+/g, " ");
  return PROJECT_TYPES.find((type) => normalize(PROJECT_TYPE_LABEL[type]) === value || normalize(type).replace(/_/g, " ") === value) ?? null;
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
  if (type === null) errors.push(typeText ? `Tipo de obra "${typeText}" no válido.` : "Falta el tipo de obra.");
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
