/**
 * Datos del informe PDF de estadísticas (puros, sin dependencias de PDF): la tabla de los últimos
 * requerimientos, los ingresos por fecha apilados por obra y el reparto por origen de la falla.
 */

/** Paleta categórica del informe (validada para daltonismo y separación); el resto va a "Otras". */
export const REPORT_PALETTE = ["#2F5BD3", "#FF6600", "#1A8F6E", "#8E44AD", "#2E9BD6", "#C9A000"] as const;
export const REPORT_OTHER_COLOR = "#9E9E9E";

export interface ReportRow {
  folio: string;
  project: string;
  unit: string;
  category: string;
  createdAt: string;
  status: string;
}

/** Fecha local de Chile (AAAA-MM-DD) de un instante ISO. */
export function santiagoDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** "jue 26-11" a partir de AAAA-MM-DD. */
export function shortDayLabel(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const weekday = new Intl.DateTimeFormat("es-CL", { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, date))).replace(".", "");
  return `${weekday} ${String(date).padStart(2, "0")}-${String(month).padStart(2, "0")}`;
}

/** Los requerimientos más recientes primero, hasta `limit`. */
export function latestRows<T extends { createdAt: string }>(rows: T[], limit: number): T[] {
  return rows.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, Math.max(0, limit));
}

export interface DayBar {
  day: string;
  label: string;
  total: number;
  /** Cantidad por serie (mismo orden que `series`). */
  counts: number[];
}

/**
 * Ingresos de las últimas `maxDays` fechas con al menos un requerimiento, apilados por obra. Las
 * obras con más ingresos toman los colores en orden fijo; desde la séptima se agrupan en "Otras".
 */
export function ingresosByDay(rows: ReportRow[], maxDays = 10): { series: { name: string; color: string; total: number }[]; bars: DayBar[] } {
  const days = [...new Set(rows.map((row) => santiagoDay(row.createdAt)))].sort().slice(-maxDays);
  const inWindow = rows.filter((row) => days.includes(santiagoDay(row.createdAt)));
  const totals = new Map<string, number>();
  for (const row of inWindow) totals.set(row.project, (totals.get(row.project) ?? 0) + 1);
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
  const named = ranked.slice(0, REPORT_PALETTE.length);
  const others = ranked.slice(REPORT_PALETTE.length);
  const series: { name: string; color: string; total: number }[] = named.map(([name, total], index) => ({ name, color: REPORT_PALETTE[index], total }));
  if (others.length > 0) series.push({ name: "Otras obras", color: REPORT_OTHER_COLOR, total: others.reduce((sum, [, count]) => sum + count, 0) });
  const seriesIndex = (project: string) => {
    const index = named.findIndex(([name]) => name === project);
    return index >= 0 ? index : series.length - 1;
  };
  const bars = days.map((day) => {
    const counts = series.map(() => 0);
    for (const row of inWindow) if (santiagoDay(row.createdAt) === day) counts[seriesIndex(row.project)] += 1;
    return { day, label: shortDayLabel(day), total: counts.reduce((sum, count) => sum + count, 0), counts };
  });
  return { series, bars };
}

/** Orígenes con más fallas (hasta 5 con color; el resto como "Otros orígenes"). */
export function originSlices(byCategory: { label: string; count: number }[], maxSlices = 5): { label: string; count: number; color: string; share: number }[] {
  const ranked = byCategory.filter((item) => item.count > 0).toSorted((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));
  const total = ranked.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) return [];
  const top = ranked.slice(0, maxSlices).map((item, index) => ({ ...item, color: REPORT_PALETTE[index] as string }));
  const rest = ranked.slice(maxSlices).reduce((sum, item) => sum + item.count, 0);
  if (rest > 0) top.push({ label: "Otros orígenes", count: rest, color: REPORT_OTHER_COLOR });
  return top.map((item) => ({ ...item, share: item.count / total }));
}
