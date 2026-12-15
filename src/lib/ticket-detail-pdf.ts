import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import { DETAIL_PHOTOS_PER_TICKET, type DetailEntry } from "@/lib/ticket-detail-report";

const BLUE = rgb(0, 0.2, 0.6);
const ORANGE = rgb(1, 0.4, 0);
const GREY = rgb(0.8, 0.8, 0.8);
const LIGHT = rgb(0.95, 0.95, 0.95);
const BLACK = rgb(0.1, 0.1, 0.1);
const MUTED = rgb(0.4, 0.4, 0.4);

/** Bytes JPEG o PNG de una foto, o null si no se pudo leer (la ficha dice que no está disponible). */
export type PhotoLoader = (reference: string) => Promise<{ bytes: Uint8Array; kind: "jpg" | "png" } | null>;

/** Enlace que se abre al tocar el rectángulo (la ubicación de la obra en Google Maps). */
function addLink(pdf: PDFDocument, page: PDFPage, rect: [number, number, number, number], url: string) {
  const annotation = pdf.context.register(pdf.context.obj({
    Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0],
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
  }));
  page.node.addAnnot(annotation);
}

export interface DetailPdfOptions {
  /** Título de la primera hoja; por defecto, el del informe completo. */
  title?: string;
  subtitle?: string;
  /** Logo Axis (PNG) arriba a la derecha de la primera hoja. */
  logo?: Uint8Array;
}

/**
 * Fichas de requerimientos (A4 horizontal, como el resumen): datos, ubicación, descripción,
 * diagnóstico de la visita, contactos si se pidieron y hasta cuatro fotos del problema. Con `summary`
 * las agrega al informe resumido; sin él, arma un PDF propio (la tarjeta del requerimiento).
 */
export async function appendDetailPages(summary: Uint8Array | null, entries: DetailEntry[], loadPhoto: PhotoLoader, options: DetailPdfOptions = {}): Promise<Uint8Array> {
  const pdf = summary ? await PDFDocument.load(summary) : await PDFDocument.create();
  if (!summary) { pdf.setTitle(options.title ?? "Requerimiento PostventAXIS"); pdf.setAuthor("PostventAXIS"); }
  const logo = options.logo ? await pdf.embedPng(options.logo) : null;
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [pageWidth, pageHeight] = [841.89, 595.28];
  const margin = 36;
  const bottom = 34;

  const safe = (value: string, f: PDFFont) => [...value.replace(/\r/g, "")].map((char) => {
    if (char === "\n") return char;
    try { f.widthOfTextAtSize(char, 10); return char; } catch { return "?"; }
  }).join("");
  const fit = (value: string, maxWidth: number, size: number, f: PDFFont) => {
    let out = safe(value, f).replace(/\n/g, " ");
    if (f.widthOfTextAtSize(out, size) <= maxWidth) return out;
    while (out.length > 1 && f.widthOfTextAtSize(`${out}…`, size) > maxWidth) out = out.slice(0, -1);
    return `${out.trimEnd()}…`;
  };
  const wrap = (value: string, maxWidth: number, size: number, f: PDFFont) => {
    const lines: string[] = [];
    for (const paragraph of safe(value, f).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(candidate, size) <= maxWidth) line = candidate;
        else { if (line) lines.push(line); line = fit(word, maxWidth, size, f); }
      }
      lines.push(line);
    }
    return lines;
  };

  let page: PDFPage;
  let y = 0;
  let pageNumber = 0;
  const newPage = () => {
    page = pdf.addPage([pageWidth, pageHeight]);
    pageNumber += 1;
    page.drawRectangle({ x: 0, y: 0, width: pageWidth * 0.58, height: 7, color: GREY });
    page.drawRectangle({ x: pageWidth * 0.58, y: 0, width: pageWidth * 0.3, height: 7, color: BLUE });
    page.drawRectangle({ x: pageWidth * 0.88, y: 0, width: pageWidth * 0.12, height: 7, color: ORANGE });
    page.drawRectangle({ x: margin, y: 12, width: pageWidth - margin * 2, height: 3, color: BLUE });
    page.drawText(`${options.title ?? "Detalle de requerimientos"} · hoja ${pageNumber}`, { x: margin, y: 20, size: 7, font, color: BLUE });
    page.drawText("www.axisdc.cl", { x: pageWidth - 105, y: 20, size: 7, font, color: BLUE });
    y = pageHeight - 40;
    if (pageNumber === 1) {
      const title = options.title ?? "Detalle de requerimientos";
      const subtitle = options.subtitle ?? `${entries.length} requerimiento${entries.length === 1 ? "" : "s"} con los filtros del informe`;
      const dims = logo ? logo.scale(0.14) : null;
      if (logo && dims) {
        page.drawImage(logo, { x: pageWidth - dims.width - margin, y: pageHeight - dims.height - 20, ...dims });
        y = pageHeight - 20 - dims.height / 2 - 6;
      }
      page.drawText(fit(title, 420, 16, bold), { x: margin, y, size: 16, font: bold, color: BLUE });
      page.drawText(fit(subtitle, 300, 9, font), { x: margin + Math.min(bold.widthOfTextAtSize(fit(title, 420, 16, bold), 16), 420) + 14, y: y + 2, size: 9, font, color: MUTED });
      y = dims ? pageHeight - 20 - dims.height - 18 : y - 24;
    }
  };
  const draw = (value: string, x: number, size: number, options: { f?: PDFFont; color?: RGB; maxWidth?: number } = {}) => {
    const f = options.f ?? font;
    page.drawText(fit(value, options.maxWidth ?? pageWidth - x - margin, size, f), { x, y, size, font: f, color: options.color ?? BLACK });
  };

  newPage();
  const contentWidth = pageWidth - margin * 2;
  const photoHeight = 120;
  for (const entry of entries) {
    const textWidth = contentWidth - 16;
    const description = wrap(entry.description || "Sin descripción.", textWidth, 8.5, font).slice(0, 14);
    const diagnosis = entry.diagnosis ? wrap(entry.diagnosis, textWidth, 8.5, font).slice(0, 10) : [];
    const height = 22 + (3 + entry.contacts.length) * 12 + 14 + description.length * 11 + (diagnosis.length ? 14 + diagnosis.length * 11 : 0) + (entry.photos.length ? photoHeight + 12 : 0) + 12;
    if (y - height < bottom && y < pageHeight - 80) newPage();
    const top = y;
    page!.drawRectangle({ x: margin, y: y - 18, width: contentWidth, height: 22, color: LIGHT });
    y -= 11;
    draw(entry.folio, margin + 8, 11, { f: bold, color: BLUE, maxWidth: 120 });
    draw(`${entry.project} · ${entry.unit}`, margin + 130, 10, { f: bold, maxWidth: contentWidth - 300 });
    draw(entry.status, pageWidth - margin - 160, 9, { f: bold, maxWidth: 152 });
    y -= 22;
    const field = (label: string, value: string, x: number, maxWidth: number) => {
      page.drawText(fit(label, 70, 7.5, bold), { x, y, size: 7.5, font: bold, color: MUTED });
      draw(value || "—", x + 62, 8.5, { maxWidth: maxWidth - 64 });
    };
    const col = contentWidth / 3;
    field("Origen", entry.category, margin + 8, col);
    field("Recinto", entry.room, margin + 8 + col, col);
    field("Ingreso", `${entry.createdAt} · ${entry.days} día${entry.days === 1 ? "" : "s"}`, margin + 8 + col * 2, col - 8);
    y -= 12;
    field("Dirección", entry.address, margin + 8, col * 2);
    field("Equipo", entry.crew, margin + 8 + col * 2, col - 8);
    y -= 12;
    field("Visita", entry.visit, margin + 8, col);
    field("Trabajo", entry.scheduled, margin + 8 + col, col);
    const mapX = margin + 8 + col * 2;
    page!.drawText("Ubicación", { x: mapX, y, size: 7.5, font: bold, color: MUTED });
    if (entry.mapUrl) {
      const label = "Ver obra en Google Maps";
      const width = font.widthOfTextAtSize(label, 8.5);
      page!.drawText(label, { x: mapX + 62, y, size: 8.5, font, color: BLUE });
      page!.drawLine({ start: { x: mapX + 62, y: y - 1.5 }, end: { x: mapX + 62 + width, y: y - 1.5 }, thickness: 0.5, color: BLUE });
      addLink(pdf, page!, [mapX + 62, y - 3, mapX + 62 + width, y + 9], entry.mapUrl);
    } else draw("—", mapX + 62, 8.5);
    for (const contact of entry.contacts) {
      y -= 12;
      field("Contacto", `${contact.label}: ${[contact.name, contact.phone, contact.email].filter(Boolean).join(" · ")}`, margin + 8, contentWidth - 16);
    }
    y -= 16;
    page!.drawText("Descripción", { x: margin + 8, y, size: 8, font: bold, color: BLUE });
    y -= 11;
    for (const line of description) { draw(line, margin + 8, 8.5); y -= 11; }
    if (diagnosis.length) {
      y -= 3;
      page!.drawText("Diagnóstico de la visita", { x: margin + 8, y, size: 8, font: bold, color: BLUE });
      y -= 11;
      for (const line of diagnosis) { draw(line, margin + 8, 8.5); y -= 11; }
    }
    if (entry.photos.length) {
      y -= 4;
      const slot = (contentWidth - 16) / DETAIL_PHOTOS_PER_TICKET;
      let x = margin + 8;
      for (const reference of entry.photos) {
        let image: PDFImage | null = null;
        try {
          const loaded = await loadPhoto(reference);
          if (loaded) image = loaded.kind === "png" ? await pdf.embedPng(loaded.bytes) : await pdf.embedJpg(loaded.bytes);
        } catch { image = null; }
        if (image) {
          const scale = Math.min((slot - 8) / image.width, photoHeight / image.height);
          page!.drawImage(image, { x, y: y - photoHeight + (photoHeight - image.height * scale), width: image.width * scale, height: image.height * scale });
        } else {
          page!.drawRectangle({ x, y: y - photoHeight, width: slot - 8, height: photoHeight, borderColor: GREY, borderWidth: 0.6 });
          page!.drawText("Foto no disponible", { x: x + 8, y: y - photoHeight / 2, size: 7.5, font, color: MUTED });
        }
        x += slot;
      }
      y -= photoHeight + 8;
    }
    page!.drawRectangle({ x: margin, y: y - 2, width: contentWidth, height: top - y + 2, borderColor: GREY, borderWidth: 0.6 });
    y -= 12;
  }
  return pdf.save();
}
