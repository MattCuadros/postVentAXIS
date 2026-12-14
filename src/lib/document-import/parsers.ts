/**
 * Lectores de documentos de postventa (texto ya extraído del PDF, digital u OCR).
 * Funciones puras y deterministas: no dependen del navegador ni del store.
 */
import { parseUnitHint, unitKey } from "@/lib/document-import/match";
import {
  emptyRequirement,
  normalizeText,
  parseDocDate,
  sentenceCase,
  type DetectedType,
  type ParsedDocument,
  type ParsedRequirement,
} from "@/lib/document-import/types";

const MONTHS: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

// ---------------------------------------------------------------------------
// Tipo de documento

export function detectDocumentType(text: string, options: { fromOcr?: boolean } = {}): DetectedType {
  const upper = text.toUpperCase();
  if (/ORDEN\s+DE\s+TRABAJO|FOLIO:?\s*OT-/.test(upper)) return "OT";
  if (/ORDEN\s+DE\s+INSPECCI[OÓ]N|FOLIO:?\s*OI-/.test(upper)) return options.fromOcr ? "OI_FIRMADA" : "OI";
  if (/POST\s*VENTA/.test(upper) && /CONFORMIDAD\s+POR\s+EJECUCI|REFERENTE\s+OT|TRABAJOS\s+REALIZADOS/.test(upper)) {
    return "INFORME_AXIS";
  }
  if (isOficio(upper)) return "OFICIO";
  if (/(^|\n)\s*ASUNTO\s*:/.test(upper) && /(^|\n)\s*DE\s*:/.test(upper)) return "EMAIL";
  return "UNKNOWN";
}

export function parseDocument(type: DetectedType, text: string): ParsedDocument {
  switch (type) {
    case "OI":
    case "OI_FIRMADA":
    case "OT":
      return parseOrder(type, text);
    case "INFORME_AXIS":
      return parseAxisReport(text);
    case "EMAIL":
      return parseEmail(text);
    case "OFICIO":
      return parseOficio(text);
    default:
      return { type, folio: null, issuedDate: null, subject: null, requirements: [emptyRequirement()], warnings: [] };
  }
}

// ---------------------------------------------------------------------------
// Utilidades

function lines(text: string): string[] {
  return text.replace(/\f/g, "\n").split(/\r?\n/).map((line) => line.replace(/\s+$/, ""));
}

/**
 * Valor de un campo "ETIQUETA : valor" en un formulario: termina al llegar a la siguiente
 * etiqueta de la misma línea (separada por 2+ espacios) o al final de la línea.
 */
function field(text: string, label: string): string | null {
  // Los dos puntos son opcionales: el OCR suele perderlos o leerlos como guion ("PROYECTO — ALTO…").
  const pattern = new RegExp(`${label}[ \\t]*[:—–-]?[ \\t]*([^\\n]*)`, "i");
  const match = pattern.exec(text);
  if (!match) return null;
  const value = match[1]
    .split(/\s{2,}[\p{L}][\p{L} ./()-]{0,30}:/u)[0]
    // El OCR suele dejar un solo espacio antes de la etiqueta siguiente: se corta en las conocidas.
    .split(INLINE_LABELS)[0]
    .trim();
  return value === "" ? null : value;
}

/** Etiquetas que aparecen a la derecha de otra en la misma línea de los formularios OI/OT. */
const INLINE_LABELS = new RegExp(
  "\\s+(?:(?:Lugar|Item|Problema|Inicio est|C\\/NC|ETAPA|MANZANA|FECHA ENTREGA|E-MAIL|MEDIO SOLICITUD|HORA|NOMBRE QUIEN|FONO CONTACTO)\\b|\\S*sv\\s*:)",
  "i",
);

/** Texto multilínea desde una etiqueta hasta la siguiente etiqueta conocida. */
function block(text: string, label: string, stopLabels: string[]): string | null {
  const start = new RegExp(`${label}\\s*:\\s*`, "i").exec(text);
  if (!start) return null;
  const rest = text.slice(start.index + start[0].length);
  const stop = new RegExp(`\\n\\s*(${stopLabels.join("|")})\\b|\\n\\s*\\n`, "i").exec(rest);
  const value = (stop ? rest.slice(0, stop.index) : rest).replace(/\s+/g, " ").trim();
  return value === "" ? null : value;
}

function firstPhone(value: string | null): string | null {
  if (!value) return null;
  const match = /(\+?56\s?)?9\s?\d{4}\s?\d{4}|\b\d{8,9}\b/.exec(value);
  return match ? match[0].replace(/\s+/g, "") : null;
}

function firstEmail(value: string | null): string | null {
  if (!value) return null;
  const match = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(value);
  return match ? match[0].toLowerCase() : null;
}

function firstTime(value: string | null): string | null {
  if (!value) return null;
  const match = /(\d{1,2}):(\d{2})/.exec(value);
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : null;
}

/** "miércoles, 19 de agosto de 2026 15:57" → { date, time }. */
function parseSpanishDateTime(value: string): { date: string; time: string | null } | null {
  const match = /(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})/i.exec(value);
  if (!match) return null;
  const month = MONTHS[match[2].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")];
  if (!month) return null;
  const date = parseDocDate(`${match[3]}-${month}-${match[1]}`);
  return date ? { date, time: firstTime(value.slice(match.index + match[0].length)) } : null;
}

// ---------------------------------------------------------------------------
// OI, OI firmada y OT (formularios del sistema de postventa)

function parseOrder(type: "OI" | "OI_FIRMADA" | "OT", text: string): ParsedDocument {
  const folio = /FOLIO\s*:?\s*(O[IT]-[A-Z0-9 ]+?-\d+\/\d+)/i.exec(text)?.[1]?.replace(/\s+/g, " ").trim() ?? null;
  const issuedDate = parseDocDate(field(text, "EMISION") ?? field(text, "EMISIÓN"));
  const warnings: string[] = [];

  const general = {
    projectHint: field(text, "PROYECTO"),
    unitHint: field(text, "PROPIEDAD") ?? field(text, "LOTE"),
    ownerName: field(text, "PROPIETARIO"),
    ownerEmail: firstEmail(field(text, "E-MAIL")),
    ownerPhone: firstPhone(field(text, "TELEFONOS") ?? field(text, "TELÉFONOS")),
    requestDate: parseDocDate(field(text, "FECHA SOLICITUD") ?? field(text, "FECHA(?=[ \t]*:)")),
  };

  const visitDate = parseDocDate(field(text, "FECHA VISITA ACORD\\.?") ?? field(text, "FECHA VISITA"));
  const visit = visitDate ? { date: visitDate, time: firstTime(field(text, "HORA")) } : null;
  const repairDate = parseDocDate(field(text, "FECHA DE REPARACION") ?? field(text, "FECHA DE REPARACIÓN"));

  const execution: { date: string; time: string | null }[] = [];
  let responsible: string | null = null;
  const executionPattern = /(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})\s*-\s*\d{1,2}:\d{2}/g;
  for (const line of lines(text)) {
    const rows = [...line.matchAll(executionPattern)];
    if (rows.length === 0) continue;
    const before = line.slice(0, rows[0].index).trim();
    if (!responsible && before && !/RESPONSABLE/i.test(before)) responsible = sentenceCase(before);
    for (const row of rows) {
      const date = parseDocDate(row[1]);
      if (date && !execution.some((item) => item.date === date)) execution.push({ date, time: firstTime(row[2]) });
    }
  }

  // Un formulario puede traer varios "REQUERIMIENTO:"; el Acta de conformidad de la OT los repite.
  const blocks = text.split(/REQUERIMIENTO\s*:\s*/i).slice(1);
  const seen = new Set<string>();
  const requirements: ParsedRequirement[] = [];

  for (const part of blocks.length > 0 ? blocks : [text]) {
    const ref = /^([A-Z0-9 ]+?-\d+\/\d+)/i.exec(part)?.[1]?.replace(/\s+/g, " ").trim() ?? null;
    if (ref && seen.has(ref)) continue;
    if (ref) seen.add(ref);

    const room = field(part, "Recinto");
    const place = field(part, "Lugar");
    const item = field(part, "Item");
    const problem = field(part, "Problema");
    const clientDescription = block(part, "Descripci[oó]n cliente", ["Detalle", "Instrucci", "Nivel", "INFORMACI", "RECEPCIONADO", "FECHA"]);
    const instruction = block(part, "Instrucci[oó]n", ["INFORMACI", "ESTADO", "RECEPCIONADO", "NIVEL", "\\f"]);

    const description = [
      clientDescription,
      instruction ? `Instrucción OT: ${instruction}` : null,
    ].filter(Boolean).join("\n") || null;

    requirements.push({
      ...emptyRequirement(),
      ...general,
      room: room ? sentenceCase([room, place].filter(Boolean).join(" · ")) : null,
      item: item ? sentenceCase(item) : null,
      problem: problem ? sentenceCase(problem) : null,
      description,
      externalRefs: [folio, ref].filter((value): value is string => Boolean(value)),
      visit,
      execution: type === "OT" ? execution : [],
      responsible: type === "OT" ? responsible : field(text, "VISITA EFECTUADA POR"),
      repairDate,
    });
  }

  if (type === "OI_FIRMADA") {
    warnings.push("Documento escaneado: la letra manuscrita (observaciones, firma, fecha de reparación) no se lee. Revisa y completa.");
  }
  if (!folio) warnings.push("No se encontró el folio del documento.");

  return { type, folio, issuedDate, subject: null, requirements, warnings };
}

// ---------------------------------------------------------------------------
// Informe de trabajo realizado AXIS (formulario "POST VENTA", normalmente escaneado)

function parseAxisReport(text: string): ParsedDocument {
  const reference = /REFERENTE\s+OT\s+([A-Z0-9 ]+?-\d+\/\d+)\s*(?:\(([^)]*)\))?/i.exec(text);
  const dates = [...text.matchAll(/\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/g)]
    .map((match) => parseDocDate(match[1]))
    .filter((value): value is string => value !== null);
  const project = /PROYECTO\s*:?\s*([A-ZÁÉÍÓÚÑ0-9][A-ZÁÉÍÓÚÑ0-9 ]{3,40}?)(?=\s{2,}|\n|$)/.exec(text)?.[1] ?? null;
  const lot = /LOTE\s*:?\s*([A-Z]-?\s?\d{1,4}[A-Z]?)/.exec(text)?.[1] ?? null;
  const name = /NOMBRE\s*:?\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]{5,60}?)(?=\s{2,}|\n|$)/.exec(text)?.[1] ?? null;
  const ref = reference?.[1]?.replace(/\s+/g, " ").trim() ?? null;

  const requirement: ParsedRequirement = {
    ...emptyRequirement(),
    projectHint: project?.trim() ?? null,
    unitHint: lot ? `Casa ${lot.replace(/[\s-]/g, "")}` : null,
    ownerName: name?.trim() ?? null,
    ownerPhone: firstPhone(field(text, "TEL[EÉ]FONO CONTACTO") ?? field(text, "TEL[EÉ]FONO")),
    problem: reference?.[2] ? sentenceCase(reference[2]) : null,
    description: reference?.[2] ? sentenceCase(reference[2]) : null,
    externalRefs: ref ? [ref] : [],
    requestDate: dates[0] ?? null,
    visit: dates[1] ? { date: dates[1], time: null } : null,
    repairDate: dates.at(-1) ?? null,
  };

  return {
    type: "INFORME_AXIS",
    folio: ref,
    issuedDate: dates.at(-1) ?? null,
    subject: null,
    requirements: [requirement],
    warnings: [
      "Informe escaneado: los trabajos realizados y la firma son manuscritos y no se leen. Revisa y completa.",
      ...(ref ? [] : ["No se encontró la OT de referencia: no se podrá enlazar con un requerimiento existente."]),
    ],
  };
}

// ---------------------------------------------------------------------------
// Correo impreso desde Gmail

const EMAIL_NOISE = [
  /CONFIDENCIALIDAD|uso exclusivo del emisor|copia de esta informaci|respondiendo este mismo|borre todos los archivos|Imprime s\s?ó\s?lo/i,
  /^\d{1,2}\/\d{1,2}\/\d{2},\s+\d{1,2}:\d{2}(\s*[ap]\.?\s?m\.?)?\s+Correo de/i,
  /^https?:\/\//i,
  /^\d+\s+mensajes?$/i,
  /^\d+K$/,
];

interface EmailMessage {
  subject: string | null;
  sent: { date: string; time: string | null } | null;
  from: { name: string | null; email: string | null } | null;
  body: string[];
}

/** Dominios de Axis: un remitente de estos dominios nunca es el propietario que reporta. */
export const INTERNAL_EMAIL_DOMAINS = ["axisdc.cl"];

function isExternalOwnerEmail(email: string | null): boolean {
  if (!email || /no-?reply/i.test(email)) return false;
  const domain = email.split("@")[1]?.toLowerCase();
  return !!domain && !INTERNAL_EMAIL_DOMAINS.includes(domain);
}

/**
 * Remitente de un encabezado "De: …": admite "Nombre Apellido <correo@dominio.cl>",
 * '"Nombre Apellido" <correo@dominio.cl>' y solo "correo@dominio.cl" (ahí el nombre no se inventa).
 */
function parseSender(line: string): { name: string | null; email: string | null } | null {
  const rest = line.replace(/^De\s*:\s*/i, "").trim();
  if (!rest) return null;
  const angled = /^"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(rest);
  if (angled) {
    const email = firstEmail(angled[2]);
    // "Nombre Apellido (Área)": el área no es parte del nombre.
    const name = angled[1].replace(/\s*\([^)]*\)\s*$/, "").trim();
    return email ? { name: name || null, email } : null;
  }
  const email = firstEmail(rest);
  return email ? { name: null, email } : null;
}

/** Teléfono en las últimas líneas del mensaje (la firma), priorizando las que lo rotulan. */
function phoneFromSignature(body: string[]): string | null {
  const tail = body.slice(-8);
  const labeled = tail.find((line) => /\b(tel[eé]fono|fono|cel(ular)?|m[oó]vil)\b/i.test(line));
  return firstPhone(labeled ?? null) ?? tail.map((line) => firstPhone(line)).find((phone) => phone !== null) ?? null;
}

function cleanSubject(value: string): string {
  return value.replace(/^\s*((RV|RE|FW|FWD|TR)\s*:\s*)+/i, "").trim();
}

function splitMessages(allLines: string[]): EmailMessage[] {
  const messages: EmailMessage[] = [];
  let current: EmailMessage | null = null;
  let inHeaders = false;

  for (const raw of allLines) {
    const line = raw.trim();
    if (EMAIL_NOISE.some((pattern) => pattern.test(line))) continue;
    if (/^(De|From)\s*:/i.test(line)) {
      current = { subject: null, sent: null, from: parseSender(line.replace(/^From\s*:/i, "De:")), body: [] };
      messages.push(current);
      inHeaders = true;
      continue;
    }
    if (!current) continue;
    if (inHeaders) {
      if (/^(Enviado(\s+el)?|Sent|Fecha)\s*:/i.test(line)) current.sent = parseSpanishDateTime(line);
      if (/^Asunto\s*:/i.test(line)) {
        current.subject = cleanSubject(line.replace(/^Asunto\s*:/i, ""));
        inHeaders = false;
      }
      continue;
    }
    current.body.push(line);
  }

  return messages;
}

const UNIT_IN_TEXT = /\b(casa\s*(?:n[°º.]?\s*)?[a-z]?-?\d{1,4}[a-z]?|depto\.?\s*\d{2,4}|departamento\s*\d{2,4}|\d{2,4}\s?-\s?[a-z]\b|[a-z]\s\d{3,4}\b)/gi;

/** Unidad mencionada en el asunto: "405-C" → "405-C"; "TH/ CASA 15" → "CASA 15". */
function unitFromSubject(subject: string): string | null {
  const match = /casa\s*(?:n[°º.]?\s*)?[a-z]?-?\d{1,4}[a-z]?|\b\d{2,4}\s?-\s?[a-z]\b|\b[a-z]\s?\d{3,4}\b|\bS\d{3,4}\b/i.exec(subject);
  return match ? match[0].trim() : null;
}

function projectFromSubject(subject: string, unit: string | null): string | null {
  const segments = subject.split(/\s+-\s+|:/).map((segment) => segment.trim()).filter(Boolean);
  const candidates = segments.filter((segment) => !(unit && segment.includes(unit)) && !/ficha\s*pv/i.test(segment));
  if (candidates.length > 0) return candidates[0];
  const beforeSlash = subject.split("/")[0]?.trim();
  return beforeSlash && beforeSlash !== subject ? beforeSlash : null;
}

const ROOM_WORDS = [
  "baño principal", "baño de servicio", "baño", "cocina", "living", "comedor", "dormitorio principal", "dormitorio",
  "logia", "terraza", "hall de acceso", "hall", "pasillo", "estacionamiento", "bodega", "fachada", "departamento general",
];

function roomFromText(value: string): string | null {
  const lower = value.toLowerCase();
  const found = ROOM_WORDS.find((word) => lower.includes(word));
  return found ? sentenceCase(found) : null;
}

const TABLE_ROW = /^(.+?)\s{2,}([A-Z]\s?\d{2,4}|\d{2,4}\s?-?\s?[A-Z]|CASA\s*\d+[A-Z]?)\s{2,}(\+?\d[\d\s]{7,}\d)\s{2,}(.*)$/i;
const BODY_END = /^(saludos|atentamente|quedo atento|adjunto|cordialmente)/i;

/** Filas de la tabla "nombre · unidad · teléfono · recinto · ítem · problema" del correo. */
function parseTableRows(body: string[]): ParsedRequirement[] {
  const rows: ParsedRequirement[] = [];
  let continuation: string[] | null = null;
  let pending: ParsedRequirement | null = null;

  function closePending() {
    if (!pending || !continuation) return;
    const extra = [...continuation];
    if (!pending.item && extra.length > 0) {
      let item = extra.shift() ?? "";
      while (item.endsWith("/") && extra.length > 0) item = `${item} ${extra.shift()}`;
      pending.item = item.trim();
    }
    if (!pending.problem && extra.length > 0) pending.problem = extra.join(" ").trim();
    finishRow(pending);
    continuation = null;
    pending = null;
  }

  function finishRow(row: ParsedRequirement) {
    row.description = [row.item, row.problem].filter(Boolean).join(": ") || null;
    if (!row.problem || row.problem.length < 12) {
      row.warnings.push(`La descripción puede venir cortada por la impresión del correo ("${row.problem ?? ""}…"). Complétala.`);
    }
  }

  for (const raw of body) {
    const line = raw.trim();
    const match = TABLE_ROW.exec(line);
    if (match) {
      closePending();
      const cells = match[4].split(/\s{2,}/).map((cell) => cell.trim()).filter(Boolean);
      const row: ParsedRequirement = {
        ...emptyRequirement(),
        ownerName: match[1].replace(/\s{2,}/g, " ").trim(),
        unitHint: match[2].trim(),
        ownerPhone: firstPhone(match[3]),
        room: cells[0] ?? null,
        item: cells[1] ?? null,
        problem: cells.slice(2).join(" ") || null,
      };
      if (cells.length < 3) {
        pending = row;
        continuation = [];
        rows.push(row);
      } else {
        finishRow(row);
        rows.push(row);
      }
      continue;
    }
    if (pending && continuation && line && !BODY_END.test(line)) {
      continuation.push(line);
      continue;
    }
    closePending();
  }
  closePending();
  return rows;
}

/** Lista numerada "1. En baño principal, …" → un requerimiento por punto. */
function parseNumberedItems(body: string[]): ParsedRequirement[] {
  const items: string[] = [];
  let current: string | null = null;

  for (const raw of body) {
    const line = raw.trim();
    const numbered = /^(\d{1,2})[.)]\s+(.*)$/.exec(line);
    if (numbered) {
      if (current) items.push(current);
      current = numbered[2];
      continue;
    }
    if (current && line && !BODY_END.test(line)) {
      current = `${current} ${line}`;
    } else if (current) {
      items.push(current);
      current = null;
    }
  }
  if (current) items.push(current);

  return items.map((text) => ({
    ...emptyRequirement(),
    room: roomFromText(text),
    description: text.replace(/\s+/g, " ").trim(),
  }));
}

const LIST_BULLET = /^[•·▪▫◦●○■□►▶➢➤✓✔\-–—*]\s*/;
/** Líneas que no son una observación: saludo, presentación de la lista, despedida o firma. */
const LIST_NOT_ITEM = /^(estimad[oa@]s?|hola|buen[oa]s\b|junto con|adjunt[oa]|reenv[ií]o|env[ií]o|te env[ií]o|les? env[ií]o|a continuaci[oó]n|favor|quedo|gracias|atte\b|saludos|atentamente|cordialmente|por favor|para:|cc:|enviado)/i;
const LIST_CLOSING = /^(saludos|atentamente|atte\b|cordialmente|quedo atent|muchas gracias|gracias)|^[━─_=]{3,}/i;

/**
 * Lista sin números (viñetas que el PDF del correo no conserva): un renglón por observación, como
 * «Pintura soplada en Of. Entrevistas». Se busca el tramo más largo de renglones cortos, que
 * empiezan con mayúscula y no continúan un párrafo; se corta en la despedida (antes de la firma).
 */
function parseListedItems(body: string[]): ParsedRequirement[] {
  const kept: string[] = [];
  for (const raw of body) {
    const line = raw.trim();
    if (LIST_CLOSING.test(line)) break;
    kept.push(line);
  }

  let best: string[] = [];
  let run: string[] = [];
  const close = () => {
    if (run.length > best.length) best = run;
    run = [];
  };
  kept.forEach((line, index) => {
    const text = line.replace(LIST_BULLET, "").trim();
    const next = kept.slice(index + 1).find((item) => item !== "") ?? "";
    const previous = index > 0 ? kept[index - 1] : "";
    const isItem =
      text.length >= 8 &&
      text.length <= 140 &&
      /^[A-ZÁÉÍÓÚÑ0-9]/.test(text) &&
      !LIST_NOT_ITEM.test(text) &&
      !/[,:;]$/.test(text) &&
      !text.includes("@") &&
      // Renglón de un párrafo partido: el siguiente sigue en minúscula o el anterior quedó a medias.
      !/^[a-záéíóúñ]/.test(next) &&
      !(previous.length >= 90 && !/[.!?]$/.test(previous));
    if (isItem) run.push(text);
    else if (text !== "") close();
  });
  close();
  if (best.length < 2) return [];

  return best.map((text) => {
    const description = text.replace(/\s+/g, " ").replace(/\.$/, "").trim();
    return { ...emptyRequirement(), room: placeFromText(description) ?? roomFromText(description), description };
  });
}

/** Recinto con nombre propio en recintos institucionales: «Sala de guardia e Informaciones», «Of. Entrevistas». */
function placeFromText(value: string): string | null {
  const match = /\b(sala\s+de\s+[^,.;]+|of(?:icina)?\.?\s+(?:de\s+)?[A-ZÁÉÍÓÚÑ][^,.;]*|camar[ií]n(?:es)?\s+[^,.;(]+|ba[ñn]os?\s+(?:de\s+)?[^,.;(/]+)/i.exec(value);
  if (!match) return null;
  const place = match[1].replace(/\s+/g, " ").trim();
  return place.charAt(0).toLocaleUpperCase("es") + place.slice(1);
}

/** Cuerpo del mensaje sin saludo ni despedida. */
function plainBody(body: string[]): string | null {
  const kept: string[] = [];
  for (const raw of body) {
    const line = raw.trim();
    if (!line) continue;
    if (BODY_END.test(line)) break;
    // Saludo con nombre ("Ma. Nombre Persona,") o fórmula de saludo al inicio.
    if (kept.length === 0 && line.endsWith(",") && line.length < 45) continue;
    const withoutGreeting = line
      .replace(/^(estimad[oa@]s?|hola)\b[^,.:]*[,.:]\s*/i, "")
      .replace(/^(buenas\s+(tardes|días|dias|noches)|junto con saludar)[,.:]?\s*/i, "")
      .trim();
    if (withoutGreeting) kept.push(withoutGreeting);
  }
  const text = kept.join(" ").replace(/\s+/g, " ").trim();
  return text === "" ? null : text;
}

function parseEmail(text: string): ParsedDocument {
  const allLines = lines(text);
  const title = allLines.map((line) => line.trim()).find((line, index) => index > 0 && line !== "" && !line.includes("@")) ?? "";
  const messages = splitMessages(allLines);
  const rawSubject = messages.find((message) => message.subject)?.subject ?? title;
  const subject = cleanSubject(rawSubject);
  const oldest = messages.at(-1);
  const isForward = /^\s*(RV|RE|FW|FWD)\s*:/i.test(rawSubject);
  const warnings: string[] = [];

  const unitHint = unitFromSubject(subject);
  const projectHint = projectFromSubject(subject, unitHint);

  // Busca requerimientos del más antiguo al más reciente: normalmente el reporte original está al final del hilo.
  let requirements: ParsedRequirement[] = [];
  let fromTable = false;
  for (const message of [...messages].reverse()) {
    requirements = parseTableRows(message.body);
    if (requirements.length > 0) {
      fromTable = true;
      break;
    }
    requirements = parseNumberedItems(message.body);
    if (requirements.length > 0) break;
    requirements = parseListedItems(message.body);
    if (requirements.length > 0) break;
  }
  if (requirements.length === 0) {
    const description = plainBody(oldest?.body ?? []) ?? subject;
    requirements = [{ ...emptyRequirement(), description, room: roomFromText(description) }];
  }

  // Un solo requerimiento (no la tabla, donde cada fila ya trae su propio propietario): se
  // completa con el remitente del mensaje más antiguo, si es externo (nunca alguien de Axis).
  const ownerMessage = isForward
    ? [...messages].reverse().find((message) => message.from && isExternalOwnerEmail(message.from.email))
    : oldest?.from && isExternalOwnerEmail(oldest.from.email) ? oldest : undefined;
  if (!fromTable && ownerMessage?.from) {
    const phone = phoneFromSignature(ownerMessage.body);
    for (const requirement of requirements) {
      requirement.ownerName ??= ownerMessage.from.name;
      requirement.ownerEmail ??= ownerMessage.from.email;
      requirement.ownerPhone ??= phone;
      requirement.ownerFromSender = true;
    }
  }

  // Unidades distintas mencionadas en el hilo: el encargado debe confirmar cuál es.
  const mentions = new Map<string, string>();
  for (const match of text.matchAll(UNIT_IN_TEXT)) {
    const hint = parseUnitHint(match[0]);
    if (hint && !mentions.has(unitKey(hint))) mentions.set(unitKey(hint), match[0].replace(/\s+/g, " ").trim());
  }
  if (mentions.size > 1) {
    warnings.push(`El correo menciona distintas unidades (${[...mentions.values()].join(", ")}). Confirma la correcta.`);
  }

  const requestDate = oldest?.sent?.date ?? null;
  for (const requirement of requirements) {
    requirement.projectHint ??= projectHint;
    requirement.unitHint ??= unitHint;
    requirement.requestDate ??= requestDate;
  }

  return { type: "EMAIL", folio: null, issuedDate: requestDate, subject, requirements, warnings };
}

// ---------------------------------------------------------------------------
// Oficio (ORD.) de un mandante institucional con informe técnico y registro fotográfico

/**
 * Oficio ordinario ("ORD. N°", "ANT.:", "MAT.:") o el informe técnico que suele acompañarlo, con
 * una foto por problema ("Foto N°1 Filtraciones en ventanas…"). El OCR lee "N°" como "N*" o "Nº".
 */
function isOficio(upper: string): boolean {
  const ord = /(^|\n)[^\n]*\bORD\.?\s*N\s*[°º*O]?/.test(upper) && /(^|\n)\s*(ANT|MAT)\.?\s*:/.test(upper);
  const report = /INFORME\s+T[EÉ]CNICO/.test(upper) && /\bFOTO\s+N\s*[°º*]/.test(upper);
  return ord || report;
}

const SHORT_MONTHS: Record<string, number> = {
  ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12,
};

/** "20.OCT.026", "20.0CT.2026" (el OCR confunde O y 0) o "20/10/2026" → "YYYY-MM-DD". */
function oficioDate(value: string): string | null {
  const short = /(\d{1,2})\s*\.\s*([0O][CT]{2}|[A-Z0]{3})\s*\.\s*(\d{2,4})/i.exec(value);
  if (short) {
    const month = SHORT_MONTHS[short[2].toUpperCase().replace(/0/g, "O")];
    const digits = short[3].replace(/^0(?=\d{2}$)/, "");
    const year = digits.length === 2 ? 2000 + Number(digits) : Number(digits);
    if (month) return parseDocDate(`${year}-${month}-${short[1]}`);
  }
  return null;
}

/** Recinto que nombra la descripción ("en oficina de Asesoría técnica", "de calabozo 2"…). */
function oficioRoom(caption: string): string | null {
  const patterns = [
    /\b(oficina\s+de\s+[^,.;]+)/i,
    /\b(calabozo\s+\d+(?:\s+de\s+(?:adultos?|menores))?)/i,
    /\b(ba[ñn]os?(?:\s+de\s+[^,.;]+)?)/i,
    /\b(sala\s+(?:de\s+)?[^,.;]+)/i,
    /\b(cocina|casino|comedor|bodega|recepci[oó]n|hall|pasillo|escalera|techumbre|cubierta|fachada|patio|estacionamientos?)\b/i,
    /\b((?:primer|segundo|tercer|cuarto|\d+\s*°?)\s+piso)\b/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(caption);
    if (match) return sentenceCase(match[1].replace(/\s+de\s+(?:la|el)$/i, ""));
  }
  return null;
}

/** ¿La línea sigue la frase de la leyenda anterior? (prosa en minúscula, no ruido del OCR). */
function continuesCaption(line: string): boolean {
  const words = line.trim().split(/\s+/);
  const letters = line.replace(/[^\p{L}]/gu, "").length;
  return /^[a-záéíóúñ]/.test(line.trim()) && words.length >= 3 && letters / Math.max(1, line.replace(/\s/g, "").length) > 0.8;
}

function parseOficio(text: string): ParsedDocument {
  const warnings: string[] = [];
  const all = lines(text);
  const upper = text.toUpperCase();

  const ordNumber = /\bORD\.?\s*N\s*[°º*O]?[\s_]*(\d{1,5})/i.exec(text)?.[1] ?? null;
  const reportNumber = /INFORME\s+T[EÉ]CNICO[\s\S]{0,120}?N\s*[°º*]\s*(\d{1,6})/i.exec(text)?.[1] ?? null;
  const folio = ordNumber ? `ORD. N° ${ordNumber}` : reportNumber ? `Informe técnico N° ${reportNumber}` : null;
  if (ordNumber) warnings.push("El número del oficio suele ir escrito a mano: revisa que corresponda.");

  // Fecha del oficio ("SANTIAGO, 20.OCT.026."), del informe, o la de la firma electrónica.
  const placeDate = /(^|\n)\s*[A-ZÁÉÍÓÚÑ ]{3,},\s*([^\n]+)/.exec(upper)?.[2] ?? "";
  const signature = /FECHA\s*\/?\s*HORA\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(text)?.[1] ?? null;
  const issuedDate = oficioDate(placeDate) ?? oficioDate(text) ?? parseDocDate(signature);

  const subject = field(text, "\\bMAT\\.?(?=\\s*:)") ?? field(text, "MATERIA");
  // Obra: "ANTECEDENTES: Cuartel … código Bip 30075895" (una línea) o el "ANT.:" del oficio (varias).
  const antecedent = field(text, "ANTECEDENTES") ?? block(text, "ANT\\.?", ["MAT", "SANTIAGO", "DE"]);
  const issuerTag = /POLIC[IÍ]A\s+DE\s+INVESTIGACIONES/i.test(text) ? " PDI" : "";
  const projectHint = antecedent ? `${antecedent.replace(/\s*c[oó]digo\s+bip\b.*$/i, "").trim()}${issuerTag}` : null;

  // Una petición por leyenda "Foto N°X …"; las fotos repetidas del mismo problema se juntan.
  const petitions: { caption: string; photos: string[] }[] = [];
  for (let index = 0; index < all.length; index += 1) {
    const match = /^\s*Foto\s+N\s*[°º*]?\s*(\S{1,3}?)\.?\s+(\S.*)$/i.exec(all[index]);
    if (!match) continue;
    let caption = match[2].trim();
    while (!/\.$/.test(caption) && index + 1 < all.length && continuesCaption(all[index + 1])) {
      index += 1;
      caption = `${caption} ${all[index].trim()}`;
    }
    caption = caption.replace(/\.$/, "").replace(/\s+/g, " ");
    // El OCR lee "5", "6" o "8" como "S" o "%": el número de foto se toma del orden si no es un dígito.
    const photo = /^\d+$/.test(match[1]) ? match[1] : String(petitions.reduce((count, item) => count + item.photos.length, 0) + 1);
    const same = petitions.find((item) => normalizeText(item.caption) === normalizeText(caption));
    if (same) same.photos.push(photo);
    else petitions.push({ caption, photos: [photo] });
  }

  const reference = reportNumber ? `Informe técnico ${reportNumber}` : ordNumber ? `ORD. ${ordNumber}` : null;
  const requirements: ParsedRequirement[] = petitions.map((petition) => {
    const photos = petition.photos.length === 1 ? `foto ${petition.photos[0]}` : `fotos ${petition.photos.slice(0, -1).join(", ")} y ${petition.photos.at(-1)}`;
    return {
      ...emptyRequirement(),
      projectHint,
      room: oficioRoom(petition.caption),
      // Elemento afectado sin el síntoma ("Filtraciones en ventanas…" → "ventanas…"): orienta el origen de la falla.
      item: petition.caption.replace(/^(?:filtraci[oó]n(?:es)?|manchas?|humedad(?:es)?|fisuras?|grietas?|da[ñn]os?)\s+(?:en|de)?\s*(?:las?|los?|el)?\s*/i, ""),
      problem: petition.caption,
      // Se cita el informe técnico (número impreso), no el del oficio, que suele ir a mano.
      description: `${sentenceCase(petition.caption)} (${reportNumber ? `informe técnico N° ${reportNumber}, ` : ""}${photos}).`,
      externalRefs: reference ? [`${reference} / ${photos}`] : [],
      requestDate: issuedDate,
    };
  });

  if (requirements.length === 0) {
    warnings.push("No encontramos peticiones con «Foto N°…»: completa el requerimiento con lo que pide el oficio.");
    requirements.push({ ...emptyRequirement(), projectHint, description: subject, requestDate: issuedDate });
  }
  return { type: "OFICIO", folio, issuedDate, subject, requirements, warnings };
}
