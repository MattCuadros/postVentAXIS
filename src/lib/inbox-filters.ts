/**
 * Filtros de la bandeja de requerimientos en la URL, para que los indicadores lleven al detalle
 * ya filtrado (ej. /admin/requerimientos?estado=TODOS&zona=z-centro&desde=2026-12-01).
 */
export interface InboxFilters {
  /** "ABIERTOS" (por defecto), "TODOS", "CASOS_ESPECIALES" o un estado del flujo. */
  status: string;
  zoneId: string;
  categoryId: string;
  /** Ingresados desde esta fecha (AAAA-MM-DD, hora local), o "" sin límite. */
  from: string;
  projectType: string;
  /** Ocultar los datos de ejemplo (los indicadores no los cuentan, salvo que se pida). */
  hideExamples: boolean;
}

export const DEFAULT_INBOX_FILTERS: InboxFilters = { status: "ABIERTOS", zoneId: "", categoryId: "", from: "", projectType: "", hideExamples: false };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseInboxFilters(params: { get(name: string): string | null }): InboxFilters {
  const from = params.get("desde") ?? "";
  return {
    status: params.get("estado") || DEFAULT_INBOX_FILTERS.status,
    zoneId: params.get("zona") ?? "",
    categoryId: params.get("origen") ?? "",
    from: ISO_DAY.test(from) ? from : "",
    projectType: params.get("tipo") ?? "",
    hideExamples: params.get("ejemplos") === "no",
  };
}

export function inboxQuery(filters: Partial<InboxFilters>): string {
  const params = new URLSearchParams();
  if (filters.status && filters.status !== DEFAULT_INBOX_FILTERS.status) params.set("estado", filters.status);
  if (filters.zoneId) params.set("zona", filters.zoneId);
  if (filters.categoryId) params.set("origen", filters.categoryId);
  if (filters.from && ISO_DAY.test(filters.from)) params.set("desde", filters.from);
  if (filters.projectType) params.set("tipo", filters.projectType);
  if (filters.hideExamples) params.set("ejemplos", "no");
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** Fecha local AAAA-MM-DD (para "desde"). */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** El requerimiento ingresó el día `from` o después (comparando en hora local). */
export function createdOnOrAfter(createdAt: string, from: string): boolean {
  return !from || localDay(new Date(createdAt)) >= from;
}
