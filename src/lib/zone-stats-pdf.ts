import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { STATUS_LABEL } from "@/lib/ticket-status";
import { STALE_DAYS, STATS_PERIOD_LABEL } from "@/lib/zone-stats";
import type { ZoneStatsExportContext } from "@/lib/export-zone-stats";
import { ingresosByDay, latestRows, originSlices, santiagoDay } from "@/lib/zone-stats-report";

const BLUE = rgb(0, 0.2, 0.6);
const ORANGE = rgb(1, 0.4, 0);
const GREY = rgb(0.8, 0.8, 0.8);
const LIGHT = rgb(0.95, 0.95, 0.95);
const GRID = rgb(0.88, 0.88, 0.88);
const BLACK = rgb(0.1, 0.1, 0.1);
const MUTED = rgb(0.4, 0.4, 0.4);
const WHITE = rgb(1, 1, 1);
const fmt = (value: number | null) => value === null ? "sin datos" : new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 }).format(value);

function hex(color: string): RGB {
  const value = Number.parseInt(color.slice(1), 16);
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

type Row = { folio: string; project: string; unit: string; category: string; createdAt: string; days: number; status: keyof typeof STATUS_LABEL };

export async function buildZoneStatsPdf(ctx: { stats: { start: string | Date | null; end: string | Date; ingresados: number; abiertos: number; atrasados: number; cerradosEnPeriodo: number; avgDaysToVisit: number | null; avgDaysToClose: number | null; enRecepcion: number; noProcede: number; byStatus: { label: string; count: number }[]; byCategory: { label: string; count: number }[]; byProject: { label: string; count: number }[]; byCrew: { label: string; count: number }[]; rows: Row[] }; filters: ZoneStatsExportContext["filters"]; filterNames: ZoneStatsExportContext["filterNames"]; encargado: string }): Promise<{ bytes: Uint8Array; filename: string }> {
  const { stats, filters, filterNames, encargado } = ctx;
  const end = new Date(stats.end);
  const start = stats.start === null ? null : new Date(stats.start);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Estadisticas PostventAXIS");
  pdf.setAuthor("PostventAXIS");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoPath = path.join(process.cwd(), "public", "brand", "logo-axis-600.png");
  const logo = await pdf.embedPng(await readFile(logoPath));
  const page = pdf.addPage([841.89, 595.28]);
  const { width, height } = page.getSize();

  /** Texto que la fuente estándar puede escribir (WinAnsi), recortado al ancho con "…". */
  const fit = (text: string, maxWidth: number, size: number, f: PDFFont = font) => {
    let safe = [...text].map((char) => { try { f.widthOfTextAtSize(char, size); return char; } catch { return "?"; } }).join("");
    if (f.widthOfTextAtSize(safe, size) <= maxWidth) return safe;
    while (safe.length > 1 && f.widthOfTextAtSize(`${safe}…`, size) > maxWidth) safe = safe.slice(0, -1);
    return `${safe.trimEnd()}…`;
  };
  const text = (page_: PDFPage, value: string, x: number, y: number, size: number, options: { f?: PDFFont; color?: RGB; maxWidth?: number } = {}) => {
    const f = options.f ?? font;
    page_.drawText(fit(value, options.maxWidth ?? width, size, f), { x, y, size, font: f, color: options.color ?? BLACK });
  };

  // Marca: huincha tricolor al pie y logo arriba a la derecha.
  page.drawRectangle({ x: 0, y: 0, width: width * 0.58, height: 7, color: GREY });
  page.drawRectangle({ x: width * 0.58, y: 0, width: width * 0.3, height: 7, color: BLUE });
  page.drawRectangle({ x: width * 0.88, y: 0, width: width * 0.12, height: 7, color: ORANGE });
  const logoDims = logo.scale(0.17);
  page.drawImage(logo, { x: width - logoDims.width - 36, y: height - logoDims.height - 22, ...logoDims });

  // Encabezado con los filtros vigentes.
  let y = height - 46;
  const headerWidth = width - 72 - logoDims.width - 16;
  text(page, "Estadísticas de postventa", 36, y, 18, { f: bold, color: BLUE }); y -= 18;
  text(page, `${filterNames.zone || "Todas mis zonas"}  |  ${filterNames.project || "Todas las obras"}  |  ${STATS_PERIOD_LABEL[filters.period]}`, 36, y, 10, { f: bold, maxWidth: headerWidth }); y -= 13;
  const range = start ? `${start.toLocaleDateString("es-CL")} al ${end.toLocaleDateString("es-CL")}` : `Hasta el ${end.toLocaleDateString("es-CL")}`;
  text(page, `Periodo: ${range}  |  Origen: ${filterNames.category || "Todos"}  |  Equipo: ${filterNames.crew || "Todos"}  |  Estado: ${filters.status}`, 36, y, 8.5, { maxWidth: headerWidth }); y -= 11;
  text(page, `Jefe PostVenta: ${encargado}  |  Generado: ${new Intl.DateTimeFormat("es-CL", { dateStyle: "long", timeStyle: "short", timeZone: "America/Santiago" }).format(end)}`, 36, y, 8.5, { maxWidth: headerWidth });
  y -= 14;

  // Ocho indicadores en una fila.
  const metrics: [string, string][] = [
    ["Ingresados", String(stats.ingresados)], ["Abiertos", String(stats.abiertos)], [`Abiertos > ${STALE_DAYS} días`, String(stats.atrasados)], ["Cierres conformes", String(stats.cerradosEnPeriodo)],
    ["Días hasta visita (prom.)", fmt(stats.avgDaysToVisit)], ["Días de cierre (prom.)", fmt(stats.avgDaysToClose)], ["Esperando conformidad", String(stats.enRecepcion)], ["No procede", String(stats.noProcede)],
  ];
  const tileGap = 6;
  const tileWidth = (width - 72 - tileGap * 7) / 8;
  const tileHeight = 38;
  metrics.forEach(([label, value], index) => {
    const x = 36 + index * (tileWidth + tileGap);
    page.drawRectangle({ x, y: y - tileHeight, width: tileWidth, height: tileHeight, color: LIGHT, borderColor: GREY, borderWidth: 0.6 });
    text(page, label, x + 6, y - 11, 6.5, { maxWidth: tileWidth - 10 });
    text(page, value, x + 6, y - 29, 13, { f: bold, color: BLUE, maxWidth: tileWidth - 10 });
  });
  y -= tileHeight + 16;

  const contentTop = y;
  const contentBottom = 34;
  const columnGap = 20;
  const tableWidth = 452;
  const rightX = 36 + tableWidth + columnGap;
  const rightWidth = width - 36 - rightX;

  // Izquierda: tabla con los últimos requerimientos del período (los que caben en la hoja).
  const rowHeight = 11.5;
  const tableHeaderHeight = 28;
  const capacity = Math.max(0, Math.floor((contentTop - contentBottom - tableHeaderHeight - 12) / rowHeight));
  const latest = latestRows(stats.rows, capacity);
  text(page, "Últimos requerimientos", 36, contentTop - 10, 11, { f: bold, color: BLUE });
  const caption = stats.rows.length === 0 ? "Sin requerimientos en el período." : latest.length < stats.rows.length ? `Los ${latest.length} más recientes de ${stats.rows.length} del período` : `${stats.rows.length} del período`;
  text(page, caption, 36 + 150, contentTop - 10, 7.5, { color: MUTED });
  const columns: { title: string; width: number; value: (row: Row) => string }[] = [
    { title: "N° req.", width: 70, value: (row) => row.folio },
    { title: "Obra", width: 92, value: (row) => row.project },
    { title: "Depto.", width: 62, value: (row) => row.unit },
    { title: "Origen", width: 78, value: (row) => row.category },
    { title: "Ingreso", width: 48, value: (row) => { const [yy, mm, dd] = santiagoDay(row.createdAt).split("-"); return `${dd}-${mm}-${yy.slice(2)}`; } },
    { title: "Estado", width: tableWidth - 70 - 92 - 62 - 78 - 48, value: (row) => STATUS_LABEL[row.status] },
  ];
  let rowY = contentTop - tableHeaderHeight;
  page.drawRectangle({ x: 36, y: rowY - 4, width: tableWidth, height: 14, color: LIGHT });
  let colX = 36;
  for (const column of columns) {
    text(page, column.title, colX + 4, rowY, 7.5, { f: bold, maxWidth: column.width - 6 });
    colX += column.width;
  }
  rowY -= rowHeight + 2;
  latest.forEach((row, index) => {
    if (index % 2 === 1) page.drawRectangle({ x: 36, y: rowY - 3.5, width: tableWidth, height: rowHeight, color: rgb(0.975, 0.975, 0.975) });
    let cellX = 36;
    for (const column of columns) {
      text(page, column.value(row), cellX + 4, rowY, 7.3, { maxWidth: column.width - 6 });
      cellX += column.width;
    }
    rowY -= rowHeight;
  });
  page.drawLine({ start: { x: 36, y: rowY + rowHeight - 3.5 }, end: { x: 36 + tableWidth, y: rowY + rowHeight - 3.5 }, thickness: 0.5, color: GREY });

  // Derecha arriba: ingresos por fecha (últimas fechas con ingresos), apilados por obra.
  const chartTop = contentTop;
  const barSection = Math.floor((contentTop - contentBottom) * 0.5);
  text(page, "Ingresos por fecha", rightX, chartTop - 10, 11, { f: bold, color: BLUE });
  text(page, "Últimas fechas con requerimientos, por obra", rightX + 108, chartTop - 10, 7.5, { color: MUTED, maxWidth: rightWidth - 108 });
  const { series, bars } = ingresosByDay(stats.rows.map((row) => ({ ...row, status: row.status as string })), 10);
  const legendRows = Math.ceil(series.length / 3);
  const legendTop = chartTop - 24;
  series.forEach((item, index) => {
    const lx = rightX + (index % 3) * (rightWidth / 3);
    const ly = legendTop - Math.floor(index / 3) * 10;
    page.drawRectangle({ x: lx, y: ly - 1, width: 7, height: 7, color: hex(item.color) });
    text(page, `${item.name} (${item.total})`, lx + 10, ly, 7, { maxWidth: rightWidth / 3 - 14 });
  });
  const plotTop = legendTop - legendRows * 10 - 8;
  const plotBottom = chartTop - barSection + 22;
  const plotLeft = rightX + 18;
  const plotWidth = rightWidth - 18;
  if (bars.length === 0) {
    text(page, "Sin ingresos en el período.", rightX, plotTop - 12, 8, { color: MUTED });
  } else {
    const maxTotal = Math.max(...bars.map((bar) => bar.total));
    const step = maxTotal <= 5 ? 1 : maxTotal <= 10 ? 2 : maxTotal <= 25 ? 5 : Math.ceil(maxTotal / 5 / 5) * 5;
    const axisMax = Math.ceil(maxTotal / step) * step;
    const scale = (plotTop - plotBottom - 10) / axisMax;
    for (let tick = 0; tick <= axisMax; tick += step) {
      const ty = plotBottom + tick * scale;
      page.drawLine({ start: { x: plotLeft, y: ty }, end: { x: plotLeft + plotWidth, y: ty }, thickness: tick === 0 ? 0.8 : 0.4, color: tick === 0 ? GREY : GRID });
      text(page, String(tick), rightX, ty - 2.5, 6.5, { color: MUTED });
    }
    const slot = plotWidth / bars.length;
    const barWidth = Math.min(26, slot * 0.6);
    bars.forEach((bar, index) => {
      const bx = plotLeft + index * slot + (slot - barWidth) / 2;
      let by = plotBottom;
      bar.counts.forEach((count, seriesIndex) => {
        if (count === 0) return;
        const h = count * scale;
        page.drawRectangle({ x: bx, y: by, width: barWidth, height: Math.max(h - 1, 0.5), color: hex(series[seriesIndex].color) });
        by += h;
      });
      const total = String(bar.total);
      page.drawText(total, { x: bx + barWidth / 2 - bold.widthOfTextAtSize(total, 7) / 2, y: by + 2, size: 7, font: bold, color: BLACK });
      // Dos líneas bajo la barra: día de la semana y fecha (dd-mm).
      bar.label.split(" ").forEach((part, line) => {
        const label = fit(part, slot - 2, 6.2);
        page.drawText(label, { x: bx + barWidth / 2 - font.widthOfTextAtSize(label, 6.2) / 2, y: plotBottom - 9 - line * 8, size: 6.2, font, color: MUTED });
      });
    });
  }

  // Derecha abajo: torta con los orígenes de falla más frecuentes.
  const pieTop = chartTop - barSection - 4;
  text(page, "Origen de las fallas", rightX, pieTop - 10, 11, { f: bold, color: BLUE });
  text(page, "Requerimientos del período por origen", rightX + 116, pieTop - 10, 7.5, { color: MUTED, maxWidth: rightWidth - 116 });
  const slices = originSlices(stats.byCategory, 5);
  if (slices.length === 0) {
    text(page, "Sin requerimientos en el período.", rightX, pieTop - 28, 8, { color: MUTED });
  } else {
    const radius = Math.min(78, (pieTop - 26 - contentBottom) / 2);
    const cx = rightX + radius + 4;
    const cy = pieTop - 22 - radius;
    if (slices.length === 1) {
      page.drawCircle({ x: cx, y: cy, size: radius, color: hex(slices[0].color) });
    } else {
      let angle = 0;
      for (const slice of slices) {
        const next = angle + slice.share * Math.PI * 2;
        const point = (a: number) => `${(radius * Math.sin(a)).toFixed(2)} ${(-radius * Math.cos(a)).toFixed(2)}`;
        const large = next - angle > Math.PI ? 1 : 0;
        page.drawSvgPath(`M 0 0 L ${point(angle)} A ${radius} ${radius} 0 ${large} 1 ${point(next)} Z`, { x: cx, y: cy, color: hex(slice.color), borderColor: WHITE, borderWidth: 1.5 });
        angle = next;
      }
    }
    const legendX = cx + radius + 18;
    const legendWidth = rightX + rightWidth - legendX;
    slices.forEach((slice, index) => {
      const ly = pieTop - 30 - index * 15;
      page.drawRectangle({ x: legendX, y: ly - 1, width: 8, height: 8, color: hex(slice.color) });
      text(page, slice.label, legendX + 12, ly, 7.8, { maxWidth: legendWidth - 70 });
      const value = `${slice.count} · ${Math.round(slice.share * 100)}%`;
      page.drawText(value, { x: rightX + rightWidth - bold.widthOfTextAtSize(value, 7.8), y: ly, size: 7.8, font: bold, color: BLACK });
    });
  }

  page.drawRectangle({ x: 36, y: 12, width: width - 72, height: 3, color: BLUE });
  page.drawText("Construimos cambios que trascienden para el futuro sostenible de nuestra sociedad.", { x: 36, y: 20, size: 7, font, color: BLUE });
  page.drawText("www.axisdc.cl", { x: width - 105, y: 20, size: 7, font, color: BLUE });
  const filename = `estadisticas-postventaxis-${filters.period.toLowerCase()}-${end.toISOString().slice(0, 10)}.pdf`;
  return { bytes: await pdf.save(), filename };
}
