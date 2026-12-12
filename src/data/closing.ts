/**
 * Adaptador del checklist de cierre de obra. Obras reales: tablas `closing_*` de Supabase (RLS y
 * funciones de las migraciones 0017 y 0020). Lo habitual es un enlace al Google Drive de Axis
 * (`link_url`); los archivos subidos antes quedan en el bucket privado `postventa` (`cierre/<obra>/<id>`).
 * Obras de ejemplo: registros en localStorage y archivos en IndexedDB, solo en este navegador.
 */
import { loadDocumentFile, saveDocumentFile } from "@/data/document-store";
import { hasGoogleSession } from "@/data/google-auth";
import { STORAGE_BUCKET, STORAGE_PREFIX } from "@/data/remote";
import {
  BASE_CLOSING_ITEMS,
  closingItemAcceptsFile,
  MAX_REGISTER_MB,
  SUBCONTRACT_REGISTER_ITEM,
  closingDocumentLink,
  DRIVE_LINK_PREFIX,
  type ClosingDocument,
  type ClosingDocumentStatus,
  type ClosingItem,
  type ClosingNotApplicable,
  MAX_CLOSING_MB,
  parseDriveLink,
} from "@/lib/closing";
import { supabaseBrowser } from "@/lib/supabase/browser";

const LOCAL_KEY = "postventaxis:cierre";
const LOCAL_PREFIX = "local:";

export interface ClosingData {
  items: ClosingItem[];
  documents: ClosingDocument[];
  notApplicable: ClosingNotApplicable[];
}

interface LocalClosing {
  items: ClosingItem[] | null;
  documents: ClosingDocument[];
  notApplicable: ClosingNotApplicable[];
}

export class ClosingError extends Error {
  constructor(public readonly code: string, message?: string) {
    super(message ?? code);
  }
}

const ERROR_MESSAGE: Record<string, string> = {
  SIN_PERMISO: "No tienes permiso para hacer este cambio en esta obra.",
  ITEM_INVALIDO: "Ese documento ya no está en la lista de cierre.",
  FALTA_COMENTARIO: "Escribe qué hay que corregir (al menos 5 caracteres).",
  FALTA_MOTIVO: "Escribe por qué no aplica.",
  DATOS_INVALIDOS: "Revisa los datos ingresados.",
  NO_EXISTE: "El documento ya no existe. Actualiza la página.",
  ARCHIVO_GRANDE: `El archivo supera ${MAX_CLOSING_MB} MB.`,
  ARCHIVO: "No pudimos subir el archivo. Revisa tu conexión e inténtalo nuevamente.",
  SOLO_ENLACE: "Este documento se entrega como enlace de Google Drive.",
  SOLO_PLANILLA: "El registro de subcontratos debe ser la planilla Excel (.xlsx, .xls o .csv).",
  PLANILLA_GRANDE: `La planilla supera ${MAX_REGISTER_MB} MB. Revisa que sea solo el registro, sin imágenes.`,
  ENLACE_INVALIDO: "Debe ser un enlace de Google Drive (drive.google.com o docs.google.com).",
};

export function closingErrorMessage(error: unknown): string {
  if (error instanceof ClosingError) return ERROR_MESSAGE[error.code] ?? "No pudimos guardar el cambio. Inténtalo nuevamente.";
  return "No pudimos guardar el cambio. Inténtalo nuevamente.";
}

function readLocal(): LocalClosing {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalClosing>;
      return { items: parsed.items ?? null, documents: (parsed.documents ?? []).map((doc) => ({ ...doc, remote: false })), notApplicable: parsed.notApplicable ?? [] };
    }
  } catch {
    // Sin almacenamiento disponible: se parte vacío.
  }
  return { items: null, documents: [], notApplicable: [] };
}

function writeLocal(data: LocalClosing): void {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
}

interface DocumentRow {
  id: string; project_id: string; item_id: string; file_path: string | null; link_url?: string | null; file_name: string; size: number;
  uploaded_by_id: string; uploaded_at: string; status: ClosingDocumentStatus; review_comment: string | null;
  reviewed_by_id: string | null; reviewed_at: string | null;
}

async function loadRemote(): Promise<ClosingData | null> {
  if (!hasGoogleSession()) return null;
  const supabase = supabaseBrowser();
  const [items, documents, notApplicable] = await Promise.all([
    supabase.from("closing_items").select("id, label, description, sort, active"),
    supabase.from("closing_documents").select("*"),
    supabase.from("closing_not_applicable").select("*"),
  ]);
  if (items.error || documents.error || notApplicable.error) return null;
  return {
    items: items.data as ClosingItem[],
    documents: (documents.data as DocumentRow[]).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      itemId: row.item_id,
      fileName: row.file_name,
      size: Number(row.size),
      file: row.link_url ? DRIVE_LINK_PREFIX + row.link_url : STORAGE_PREFIX + row.file_path,
      remote: true,
      uploadedById: row.uploaded_by_id,
      uploadedAt: row.uploaded_at,
      status: row.status,
      reviewComment: row.review_comment,
      reviewedById: row.reviewed_by_id,
      reviewedAt: row.reviewed_at,
    })),
    notApplicable: (notApplicable.data as { project_id: string; item_id: string; reason: string; marked_by_id: string; marked_at: string }[]).map((row) => ({
      projectId: row.project_id,
      itemId: row.item_id,
      reason: row.reason,
      markedById: row.marked_by_id,
      markedAt: row.marked_at,
    })),
  };
}

/** Todo lo visible: lo real (si hay sesión real; ya filtrado por RLS) más lo de ejemplo de este navegador. */
export async function loadClosing(): Promise<ClosingData & { remote: boolean }> {
  const local = readLocal();
  const remote = await loadRemote();
  return {
    remote: remote !== null,
    items: remote?.items.length ? remote.items : local.items ?? BASE_CLOSING_ITEMS,
    documents: [...(remote?.documents ?? []), ...local.documents],
    notApplicable: [...(remote?.notApplicable ?? []), ...local.notApplicable],
  };
}

async function rpc(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await supabaseBrowser().rpc(name, args);
  if (error) throw new ClosingError("ERROR", error.message);
  const result = (data ?? {}) as Record<string, unknown>;
  if (result.status !== "OK") throw new ClosingError(String(result.status ?? "ERROR"));
  return result;
}

export async function uploadClosingDocument(real: boolean, projectId: string, itemId: string, file: File, actorId: string): Promise<void> {
  if (!closingItemAcceptsFile(itemId)) throw new ClosingError("SOLO_ENLACE");
  if (itemId === SUBCONTRACT_REGISTER_ITEM) {
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new ClosingError("SOLO_PLANILLA");
    if (file.size > MAX_REGISTER_MB * 1024 * 1024) throw new ClosingError("PLANILLA_GRANDE");
  }
  if (file.size > MAX_CLOSING_MB * 1024 * 1024) throw new ClosingError("ARCHIVO_GRANDE");
  const id = crypto.randomUUID();
  if (real) {
    const path = `cierre/${projectId}/${id}`;
    const storage = supabaseBrowser().storage.from(STORAGE_BUCKET);
    const { error } = await storage.upload(path, file, { upsert: false, contentType: file.type || "application/octet-stream" });
    if (error) throw new ClosingError(/row-level|unauthorized|403/i.test(error.message) ? "SIN_PERMISO" : "ARCHIVO", error.message);
    try {
      await rpc("closing_add_document", { p_id: id, p_project: projectId, p_item: itemId, p_path: path, p_name: file.name, p_size: file.size });
    } catch (rpcError) {
      await storage.remove([path]);
      throw rpcError;
    }
    return;
  }
  await saveDocumentFile(`cierre-${id}`, file);
  const local = readLocal();
  writeLocal({
    ...local,
    notApplicable: local.notApplicable.filter((na) => !(na.projectId === projectId && na.itemId === itemId)),
    documents: [...local.documents, {
      id, projectId, itemId, fileName: file.name, size: file.size, file: LOCAL_PREFIX + id, remote: false, uploadedById: actorId,
      uploadedAt: new Date().toISOString(), status: "CARGADO", reviewComment: null, reviewedById: null, reviewedAt: null,
    }],
  });
}

/** Registra un documento como enlace al Google Drive de Axis (no ocupa Supabase Storage). */
export async function addClosingLink(real: boolean, projectId: string, itemId: string, link: string, name: string, actorId: string): Promise<void> {
  const parsed = parseDriveLink(link);
  if (!parsed.ok) throw new ClosingError("ENLACE_INVALIDO");
  if (name.trim().length < 2) throw new ClosingError("DATOS_INVALIDOS");
  const id = crypto.randomUUID();
  if (real) {
    await rpc("closing_add_link", { p_id: id, p_project: projectId, p_item: itemId, p_url: parsed.url, p_name: name.trim() });
    return;
  }
  const local = readLocal();
  writeLocal({
    ...local,
    notApplicable: local.notApplicable.filter((na) => !(na.projectId === projectId && na.itemId === itemId)),
    documents: [...local.documents, {
      id, projectId, itemId, fileName: name.trim().slice(0, 200), size: 0, file: DRIVE_LINK_PREFIX + parsed.url, remote: false, uploadedById: actorId,
      uploadedAt: new Date().toISOString(), status: "CARGADO", reviewComment: null, reviewedById: null, reviewedAt: null,
    }],
  });
}

export async function reviewClosingDocument(doc: ClosingDocument, status: ClosingDocumentStatus, comment: string | null, actorId: string): Promise<void> {
  if (status === "OBSERVADO" && (comment ?? "").trim().length < 5) throw new ClosingError("FALTA_COMENTARIO");
  if (doc.remote) {
    await rpc("closing_review_document", { p_id: doc.id, p_status: status, p_comment: comment });
    return;
  }
  const local = readLocal();
  const reviewed = status !== "CARGADO";
  writeLocal({
    ...local,
    documents: local.documents.map((item) => (item.id === doc.id
      ? { ...item, status, reviewComment: comment?.trim() || null, reviewedById: reviewed ? actorId : null, reviewedAt: reviewed ? new Date().toISOString() : null }
      : item)),
  });
}

export async function deleteClosingDocument(doc: ClosingDocument): Promise<void> {
  if (doc.remote) {
    const result = await rpc("closing_delete_document", { p_id: doc.id });
    if (typeof result.path === "string") await supabaseBrowser().storage.from(STORAGE_BUCKET).remove([result.path]);
    return;
  }
  const local = readLocal();
  writeLocal({ ...local, documents: local.documents.filter((item) => item.id !== doc.id) });
}

export async function setClosingNotApplicable(real: boolean, projectId: string, itemId: string, reason: string | null, actorId: string): Promise<void> {
  if (reason !== null && reason.trim().length < 3) throw new ClosingError("FALTA_MOTIVO");
  if (real) {
    await rpc("closing_set_not_applicable", { p_project: projectId, p_item: itemId, p_reason: reason?.trim() ?? null });
    return;
  }
  const local = readLocal();
  const others = local.notApplicable.filter((na) => !(na.projectId === projectId && na.itemId === itemId));
  writeLocal({
    ...local,
    notApplicable: reason === null ? others : [...others, { projectId, itemId, reason: reason.trim(), markedById: actorId, markedAt: new Date().toISOString() }],
  });
}

/** Crea o edita un ítem de la lista. Con sesión real queda en el servidor para todas las obras. */
export async function saveClosingItem(real: boolean, item: ClosingItem, currentItems: readonly ClosingItem[]): Promise<void> {
  if (!/^[a-z0-9-]{3,60}$/.test(item.id) || item.label.trim().length < 2) throw new ClosingError("DATOS_INVALIDOS");
  if (real) {
    await rpc("closing_save_item", { p_id: item.id, p_label: item.label.trim(), p_description: item.description, p_active: item.active });
    return;
  }
  const local = readLocal();
  const items = local.items ?? [...currentItems];
  const exists = items.some(({ id }) => id === item.id);
  const sort = exists ? item.sort : Math.max(0, ...items.map(({ sort: value }) => value)) + 10;
  writeLocal({ ...local, items: exists ? items.map((current) => (current.id === item.id ? { ...item, sort } : current)) : [...items, { ...item, sort }] });
}

/** URL para abrir o descargar el archivo (firmada por 1 hora si es real). */
export async function closingDocumentUrl(doc: ClosingDocument): Promise<string | null> {
  const link = closingDocumentLink(doc);
  if (link) return link;
  if (doc.file.startsWith(STORAGE_PREFIX)) {
    // La ruta no lleva extensión: la descarga usa el nombre original del archivo.
    const { data, error } = await supabaseBrowser().storage.from(STORAGE_BUCKET).createSignedUrl(doc.file.slice(STORAGE_PREFIX.length), 3600, { download: doc.fileName });
    return error ? null : data.signedUrl;
  }
  const blob = await loadDocumentFile(`cierre-${doc.file.slice(LOCAL_PREFIX.length)}`);
  return blob ? URL.createObjectURL(blob) : null;
}
