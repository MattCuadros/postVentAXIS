import type { Project, User } from "@/types/domain";

/**
 * Checklist de cierre de obra: documentos de calidad que el equipo de obra entrega al terminar y
 * que forman parte del conocimiento de Postventa. Lógica pura (sin Supabase ni navegador): la usan
 * la pantalla, el adaptador `src/data/closing.ts` y las pruebas.
 */

export interface ClosingItem {
  id: string;
  label: string;
  description: string | null;
  sort: number;
  active: boolean;
}

export type ClosingDocumentStatus = "CARGADO" | "APROBADO" | "OBSERVADO";

export interface ClosingDocument {
  id: string;
  projectId: string;
  itemId: string;
  fileName: string;
  size: number;
  /** "sb:cierre/<obra>/<id>" en Supabase Storage, o "local:<id>" (IndexedDB) en datos de ejemplo. */
  file: string;
  uploadedById: string;
  uploadedAt: string;
  status: ClosingDocumentStatus;
  reviewComment: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
}

export interface ClosingNotApplicable {
  projectId: string;
  itemId: string;
  reason: string;
  markedById: string;
  markedAt: string;
}

export type ClosingItemState = "PENDIENTE" | "CARGADO" | "OBSERVADO" | "APROBADO" | "NO_APLICA";

export const CLOSING_STATE_LABEL: Record<ClosingItemState, string> = {
  PENDIENTE: "Pendiente",
  CARGADO: "Por revisar",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
  NO_APLICA: "No aplica",
};

export const CLOSING_DOC_STATUS_LABEL: Record<ClosingDocumentStatus, string> = {
  CARGADO: "Por revisar",
  APROBADO: "Aprobado",
  OBSERVADO: "Observado",
};

/** Máximo por archivo (lo valida también la base de datos). */
export const MAX_CLOSING_MB = 20;

/** Ítem del registro de subcontratos: además del archivo, se importa a "Equipos de trabajo". */
export const SUBCONTRACT_REGISTER_ITEM = "registro-subcontratos";

/** Lista base (igual a la semilla de la migración 0017). El superadministrador la ajusta. */
export const BASE_CLOSING_ITEMS: ClosingItem[] = [
  { id: "evaluacion-subcontratos", label: "Evaluación final de subcontratistas", description: "Formulario AXIS-SGC firmado por el administrador de obra, uno por subcontrato.", sort: 10, active: true },
  { id: "registro-subcontratos", label: "Registro de subcontratos", description: "Planilla formato Axis con razón social, RUT, contacto, especialidad y evaluación de cada subcontrato.", sort: 20, active: true },
  { id: "planos-as-built", label: "Planos as-built", description: "Planos de arquitectura, estructura e instalaciones tal como quedaron construidos.", sort: 30, active: true },
  { id: "manual-uso", label: "Manual de uso y mantención", description: "Manual entregado a propietarios o administración (uso, cuidados y mantenciones).", sort: 40, active: true },
  { id: "garantias-equipos", label: "Garantías y certificados de equipos y materiales", description: "Garantías de proveedores, certificados de equipos (calefón, bombas, ascensores, etc.) y fichas técnicas.", sort: 50, active: true },
  { id: "recepcion-municipal", label: "Certificado de recepción final municipal", description: "Certificado de recepción definitiva de obras de edificación (DOM).", sort: 60, active: true },
  { id: "protocolos-calidad", label: "Protocolos y ensayos de calidad", description: "Protocolos de inspección, pruebas de instalaciones y ensayos de laboratorio.", sort: 70, active: true },
  { id: "actas-entrega", label: "Actas de entrega", description: "Actas de entrega a propietarios o administración, con observaciones.", sort: 80, active: true },
];

/** Id de un ítem nuevo a partir de su nombre ("Planos de clima" → "planos-de-clima"). */
export function closingItemId(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Estado de un ítem en una obra: "No aplica" si se marcó así; si no, el mejor documento cargado
 * (uno aprobado basta; uno nuevo por revisar pesa más que uno observado).
 */
export function itemState(docs: readonly ClosingDocument[], notApplicable: ClosingNotApplicable | undefined): ClosingItemState {
  if (notApplicable) return "NO_APLICA";
  if (docs.length === 0) return "PENDIENTE";
  if (docs.some((doc) => doc.status === "APROBADO")) return "APROBADO";
  if (docs.some((doc) => doc.status === "CARGADO")) return "CARGADO";
  return "OBSERVADO";
}

export interface ClosingProgress {
  total: number;
  /** Aprobados + no aplica: lo que ya no requiere nada. */
  done: number;
  toReview: number;
  observed: number;
  pending: number;
  percent: number;
}

/** Avance de una obra sobre los ítems activos. */
export function closingProgress(
  projectId: string,
  items: readonly ClosingItem[],
  documents: readonly ClosingDocument[],
  notApplicable: readonly ClosingNotApplicable[],
): ClosingProgress {
  const progress = { total: 0, done: 0, toReview: 0, observed: 0, pending: 0, percent: 0 };
  for (const item of items.filter(({ active }) => active)) {
    const state = itemState(
      documents.filter((doc) => doc.projectId === projectId && doc.itemId === item.id),
      notApplicable.find((na) => na.projectId === projectId && na.itemId === item.id),
    );
    progress.total += 1;
    if (state === "APROBADO" || state === "NO_APLICA") progress.done += 1;
    else if (state === "CARGADO") progress.toReview += 1;
    else if (state === "OBSERVADO") progress.observed += 1;
    else progress.pending += 1;
  }
  progress.percent = progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);
  return progress;
}

export function sortedItems(items: readonly ClosingItem[]): ClosingItem[] {
  return items.toSorted((a, b) => a.sort - b.sort || a.label.localeCompare(b.label, "es"));
}

/** Obras cuyo cierre puede ver: superadministrador todas; encargado las de sus zonas; administrador de obra las suyas. */
export function closingProjectsFor(user: User, projects: readonly Project[]): Project[] {
  if (user.role === "ADMIN") return [...projects];
  if (user.role === "ENCARGADO") return projects.filter((project) => user.zoneIds.includes(project.zoneId));
  if (user.role === "ADMIN_OBRA") return projects.filter((project) => user.projectIds.includes(project.id));
  return [];
}

/** Cargar documentos y marcar "No aplica": el administrador de obra (las suyas) y el superadministrador. */
export function canUploadClosing(user: User, projectId: string): boolean {
  return user.role === "ADMIN" || (user.role === "ADMIN_OBRA" && user.projectIds.includes(projectId));
}

/** Aprobar u observar documentos y ajustar la lista: solo el superadministrador. */
export function canReviewClosing(user: User): boolean {
  return user.role === "ADMIN";
}

/** Quitar un documento: quien puede cargar, salvo que ya esté aprobado (eso solo el superadministrador). */
export function canDeleteClosingDocument(user: User, doc: ClosingDocument): boolean {
  return canUploadClosing(user, doc.projectId) && (user.role === "ADMIN" || doc.status !== "APROBADO");
}

/** Importar el registro de subcontratos a "Equipos de trabajo": superadministrador y encargado de la zona. */
export function canImportSubcontracts(user: User, project: Project): boolean {
  return user.role === "ADMIN" || (user.role === "ENCARGADO" && user.zoneIds.includes(project.zoneId));
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-CL", { maximumFractionDigits: 1 })} MB`;
}
