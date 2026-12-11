import { normalizePhone } from "@/lib/phone";
import { normalize, parseSheetDate } from "@/lib/sheet";
import type { Project, SubcontractCategory, SubcontractEvaluation, WorkCrew } from "@/types/domain";

/**
 * Registro de subcontratos del cierre de obra (planilla formato Axis). El equipo de obra lo llena
 * y, al importarlo, cada fila crea o actualiza un subcontrato en "Equipos de trabajo" de esa obra.
 * Puro: lo usan la pantalla y las pruebas.
 */

export const SUBCONTRACT_HEADERS = [
  "Razón social",
  "RUT",
  "Especialidad",
  "Nombre contacto",
  "Teléfono",
  "Correo",
  "Obra (código)",
  "Fecha evaluación",
  "Nota final",
  "Categoría",
  "Recomienda",
] as const;

export const SUBCONTRACT_TITLE = "REGISTRO DE SUBCONTRATOS – CIERRE DE OBRA";

/** Filas de la hoja "Registro": bloque de título formato Axis, encabezado y una fila por subcontrato. */
export function subcontractTemplateRows(project: Pick<Project, "name" | "code"> | null): string[][] {
  return [
    ["AXIS Desarrollos Constructivos", "", "", "", "", "", "", "", "", "", "Construimos cambios"],
    [SUBCONTRACT_TITLE],
    [`Obra: ${project ? `${project.name} (${project.code})` : ""}`, "", "", "", "", "", "", "Completado por:", "", "Fecha:", ""],
    [],
    [...SUBCONTRACT_HEADERS],
    ["Constructora Ejemplo SpA", "76.123.456-0", "Pintura", "Nombre Apellido", "+56 9 1234 5678", "contacto@ejemplo.cl", project?.code ?? "OBRA", "30-11-2026", "5,8", "B", "Sí"],
  ];
}

export const SUBCONTRACT_INSTRUCTIONS: string[][] = [
  ["Instrucciones"],
  ["1. Una fila por subcontrato que prestó servicio en la obra. Borre la fila de ejemplo."],
  ["2. Razón social y Obra (código) son obligatorias. Si se deja vacía la obra, se usa la obra en la que se importa."],
  ["3. RUT con dígito verificador (76.123.456-0). Si el subcontrato ya existe con ese RUT, se actualizan sus datos."],
  ["4. Teléfono chileno (+56 9 1234 5678) y correo del contacto que atenderá garantías."],
  ["5. Evaluación según el formulario AXIS-SGC «Evaluación final de subcontratistas»: nota de 1,0 a 7,0, categoría A, B, C o D y si se recomienda (Sí/No)."],
  ["6. Suba también el PDF firmado de cada evaluación en el ítem «Evaluación final de subcontratistas»."],
];

export function cleanRut(text: string): string | null {
  const compact = text.replace(/[.\s]/g, "").toUpperCase();
  const match = /^(\d{7,8})-?([\dK])$/.exec(compact);
  if (!match) return null;
  const [, body, dv] = match;
  let sum = 0;
  let factor = 2;
  for (let index = body.length - 1; index >= 0; index -= 1) {
    sum += Number(body[index]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const expected = 11 - (sum % 11);
  const check = expected === 11 ? "0" : expected === 10 ? "K" : String(expected);
  if (check !== dv) return null;
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}

export interface SubcontractRow {
  /** Fila en la planilla (1 = primera), para los mensajes. */
  line: number;
  name: string;
  rut: string | null;
  specialty: string | null;
  contactName: string;
  phone: string;
  email: string | null;
  projectId: string;
  evaluation: SubcontractEvaluation | null;
}

export interface SubcontractParseResult {
  rows: SubcontractRow[];
  errors: string[];
  warnings: string[];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cellText(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "").trim();
}

function parseGrade(text: string): number | null | undefined {
  if (text === "") return null;
  const value = Number(text.replace(",", "."));
  if (!Number.isFinite(value) || value < 1 || value > 7) return undefined;
  return Math.round(value * 10) / 10;
}

function parseYesNo(text: string): boolean | null | undefined {
  const value = normalize(text);
  if (value === "") return null;
  if (["si", "s", "yes", "x"].includes(value)) return true;
  if (["no", "n"].includes(value)) return false;
  return undefined;
}

/**
 * Lee la planilla como matriz de celdas: busca la fila de encabezado (la que tiene "Razón social" y
 * "RUT"), valida cada fila y resuelve la obra por código. `defaultProject` se usa si la columna
 * de obra viene vacía (importación desde el checklist de esa obra).
 */
export function parseSubcontractSheet(matrix: readonly (readonly unknown[])[], projects: readonly Project[], defaultProject: Project | null): SubcontractParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows: SubcontractRow[] = [];
  const headerIndex = matrix.findIndex((row) => {
    const cells = row.map((cell) => normalize(cellText(cell)));
    return cells.includes("razon social") && cells.includes("rut");
  });
  if (headerIndex === -1) {
    return { rows, errors: ["No encontramos el encabezado (Razón social, RUT, …). Usa la plantilla del registro de subcontratos."], warnings };
  }
  const header = matrix[headerIndex].map((cell) => normalize(cellText(cell)));
  const column = (name: string) => header.indexOf(normalize(name));
  const columns = Object.fromEntries(SUBCONTRACT_HEADERS.map((name) => [name, column(name)])) as Record<(typeof SUBCONTRACT_HEADERS)[number], number>;
  const byCode = new Map(projects.map((project) => [normalize(project.code), project]));

  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const raw = matrix[index];
    const get = (name: (typeof SUBCONTRACT_HEADERS)[number]) => (columns[name] === -1 ? "" : cellText(raw[columns[name]]));
    if (SUBCONTRACT_HEADERS.every((name) => get(name) === "")) continue;
    const line = index + 1;
    const name = get("Razón social");
    if (name === "Constructora Ejemplo SpA") continue;
    const rowErrors: string[] = [];
    if (name === "") rowErrors.push("falta la razón social");

    const rutText = get("RUT");
    const rut = rutText === "" ? null : cleanRut(rutText);
    if (rutText !== "" && rut === null) rowErrors.push(`el RUT «${rutText}» no es válido`);

    const code = get("Obra (código)");
    const project = code === "" ? defaultProject : byCode.get(normalize(code)) ?? null;
    if (project === null) rowErrors.push(code === "" ? "falta el código de la obra" : `no hay una obra con código «${code}»`);

    const phoneText = get("Teléfono");
    const phone = phoneText === "" ? "" : normalizePhone(phoneText);
    if (phone === null) rowErrors.push(`el teléfono «${phoneText}» no es válido`);

    const emailText = get("Correo").toLowerCase();
    if (emailText !== "" && !EMAIL.test(emailText)) rowErrors.push(`el correo «${emailText}» no es válido`);

    const dateText = get("Fecha evaluación");
    const date = dateText === "" ? null : parseSheetDate(dateText);
    if (dateText !== "" && date === null) rowErrors.push(`la fecha «${dateText}» no es válida (usa 30-11-2026)`);

    const grade = parseGrade(get("Nota final"));
    if (grade === undefined) rowErrors.push("la nota final debe ir de 1,0 a 7,0");

    const categoryText = get("Categoría").toUpperCase();
    const category = categoryText === "" ? null : (["A", "B", "C", "D"].includes(categoryText) ? (categoryText as SubcontractCategory) : undefined);
    if (category === undefined) rowErrors.push("la categoría debe ser A, B, C o D");

    const recommended = parseYesNo(get("Recomienda"));
    if (recommended === undefined) rowErrors.push("«Recomienda» debe ser Sí o No");

    if (rowErrors.length > 0 || project === null || phone === null || grade === undefined || category === undefined || recommended === undefined) {
      errors.push(`Fila ${line}${name ? ` (${name})` : ""}: ${rowErrors.join("; ")}.`);
      continue;
    }
    if (rut === null) warnings.push(`Fila ${line} (${name}): sin RUT; se busca por razón social.`);
    if (phone === "" && emailText === "") warnings.push(`Fila ${line} (${name}): sin teléfono ni correo de contacto.`);

    const hasEvaluation = date !== null || grade !== null || category !== null || recommended !== null;
    rows.push({
      line,
      name,
      rut,
      specialty: get("Especialidad") || null,
      contactName: get("Nombre contacto"),
      phone,
      email: emailText || null,
      projectId: project.id,
      evaluation: hasEvaluation ? { date, grade, category, recommended } : null,
    });
  }
  if (rows.length === 0 && errors.length === 0) errors.push("La planilla no tiene subcontratos (solo el encabezado o la fila de ejemplo).");
  return { rows, errors, warnings };
}

export interface CrewUpsertPlan {
  crews: WorkCrew[];
  created: number;
  updated: number;
}

/**
 * Subcontratos a crear o actualizar. Se reconoce uno existente por RUT y, si no tiene, por razón
 * social. Lo que viene vacío en la planilla no borra lo que ya estaba; las obras se suman.
 */
export function planCrewUpsert(rows: readonly SubcontractRow[], crews: readonly WorkCrew[], projects: readonly Project[], newId: () => string = () => crypto.randomUUID()): CrewUpsertPlan {
  const result = new Map<string, WorkCrew>();
  let created = 0;
  let updated = 0;
  const pool = () => [...crews.filter(({ id }) => !result.has(id)), ...result.values()];
  for (const row of rows) {
    const project = projects.find(({ id }) => id === row.projectId);
    if (!project) continue;
    const existing = pool().find((crew) => crew.type === "SUBCONTRATO" && (
      (row.rut !== null && crew.rut != null && crew.rut === row.rut)
      || ((row.rut === null || crew.rut == null) && normalize(crew.name) === normalize(row.name))
    ));
    if (existing) {
      const wasNew = !crews.some(({ id }) => id === existing.id);
      if (!wasNew && !result.has(existing.id)) updated += 1;
      result.set(existing.id, {
        ...existing,
        name: row.name,
        rut: row.rut ?? existing.rut ?? null,
        specialty: row.specialty ?? existing.specialty ?? null,
        contactName: row.contactName || existing.contactName,
        phone: row.phone || existing.phone,
        email: row.email ?? existing.email ?? null,
        evaluation: row.evaluation ?? existing.evaluation ?? null,
        projectIds: existing.projectIds.includes(project.id) ? existing.projectIds : [...existing.projectIds, project.id],
      });
    } else {
      created += 1;
      const crew: WorkCrew = {
        id: newId(),
        name: row.name,
        type: "SUBCONTRATO",
        contactName: row.contactName,
        phone: row.phone,
        zoneId: project.zoneId,
        projectIds: [project.id],
        rut: row.rut,
        specialty: row.specialty,
        email: row.email,
        evaluation: row.evaluation,
      };
      result.set(crew.id, crew);
    }
  }
  return { crews: [...result.values()], created, updated };
}

/** Descarga la plantilla .xlsx (hoja "Registro" + "Instrucciones"). */
export async function downloadSubcontractTemplate(project: Pick<Project, "name" | "code"> | null): Promise<void> {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(subcontractTemplateRows(project));
  sheet["!cols"] = [34, 15, 20, 24, 18, 28, 14, 16, 10, 10, 18].map((wch) => ({ wch }));
  sheet["!merges"] = [{ s: { r: 1, c: 0 }, e: { r: 1, c: 10 } }];
  XLSX.utils.book_append_sheet(book, sheet, "Registro");
  const help = XLSX.utils.aoa_to_sheet(SUBCONTRACT_INSTRUCTIONS);
  help["!cols"] = [{ wch: 120 }];
  XLSX.utils.book_append_sheet(book, help, "Instrucciones");
  XLSX.writeFile(book, `registro-subcontratos${project ? `-${project.code}` : ""}.xlsx`);
}

/** Lee la primera hoja como matriz de celdas (el encabezado no está en la primera fila). */
export async function readSubcontractFile(file: File): Promise<unknown[][]> {
  const XLSX = await import("xlsx");
  const isCsv = file.name.toLowerCase().endsWith(".csv");
  const book = isCsv
    ? XLSX.read((await file.text()).replace(/^﻿/, ""), { type: "string", raw: true })
    : XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const sheet = book.Sheets[book.SheetNames[0] ?? ""];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true });
}
