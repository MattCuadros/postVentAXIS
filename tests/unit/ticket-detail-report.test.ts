import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { createSeedState } from "@/data/store";
import { computeZoneStats, DEFAULT_FILTERS } from "@/lib/zone-stats";
import { detailEntries, DETAIL_PHOTOS_PER_TICKET } from "@/lib/ticket-detail-report";
import { appendDetailPages } from "@/lib/ticket-detail-pdf";
import type { TicketMedia } from "@/types/domain";

const state = createSeedState();
const photo = (id: string, stage: TicketMedia["stage"], type: TicketMedia["type"] = "IMAGE"): TicketMedia => ({ id, url: `data:image/png;base64,${id}`, type, durationSeconds: null, stage, uploadedById: "u-admin", createdAt: "2026-12-01T12:00:00.000Z" });

function rows() {
  const ticket = state.tickets[0];
  const tickets = state.tickets.map((item) => item.id === ticket.id
    ? { ...item, media: [photo("a", "PROBLEMA"), photo("v", "PROBLEMA", "VIDEO"), photo("s", "SOLUCION"), photo("b", "PROBLEMA"), photo("c", "PROBLEMA"), photo("d", "PROBLEMA"), photo("e", "PROBLEMA")] }
    : item);
  const history = [...state.statusHistory, { ...state.statusHistory[0], id: "h-diag", ticketId: ticket.id, from: "EN_REVISION" as const, to: "VISITA_INSPECTIVA" as const, comment: "Enchufe sin tierra en cocina; cambiar.", createdAt: "2026-12-02T12:00:00.000Z" }];
  const stats = computeZoneStats({ ...DEFAULT_FILTERS, period: "TODO" }, { tickets, history, units: state.units, projects: state.projects, categories: state.categories, crews: state.crews });
  return { stats, history, ticket };
}

describe("informe completo", () => {
  it("una ficha por requerimiento con diagnóstico y solo fotos del problema (máx. 4), sin contacto por defecto", () => {
    const { stats, history, ticket } = rows();
    const entries = detailEntries(stats.rows, { history, users: state.users, projects: state.projects }, { includeContact: false });
    expect(entries).toHaveLength(stats.rows.length);
    const entry = entries.find((item) => item.folio === ticket.folio)!;
    expect(entry.diagnosis).toBe("Enchufe sin tierra en cocina; cambiar.");
    expect(entry.photos).toHaveLength(DETAIL_PHOTOS_PER_TICKET);
    expect(entry.photos.every((url) => !url.endsWith(",v") && !url.endsWith(",s"))).toBe(true);
    expect(entries.every((item) => item.contacts.length === 0)).toBe(true);
    expect(entry.mapUrl).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
    expect(entry.address).toBe("Av. Ejemplo 1234, Santiago");
  });

  it("con contacto, lleva nombre, teléfono y correo del titular", () => {
    const { stats, history } = rows();
    const entries = detailEntries(stats.rows, { history, users: state.users, projects: state.projects }, { includeContact: true });
    const withOwner = stats.rows.findIndex((row) => row.unit?.ownerId);
    const owner = state.users.find((user) => user.id === stats.rows[withOwner].unit!.ownerId)!;
    expect(entries[withOwner].contacts[0]).toMatchObject({ name: owner.name, email: owner.email, phone: owner.phone });
  });

  it("agrega las fichas al PDF resumido, también si una foto no se puede leer", async () => {
    const { stats, history } = rows();
    const entries = detailEntries(stats.rows, { history, users: state.users, projects: state.projects }, { includeContact: false });
    const summary = await PDFDocument.create();
    summary.addPage([841.89, 595.28]);
    const bytes = await appendDetailPages(await summary.save(), entries, async () => null);
    const card = await PDFDocument.load(await appendDetailPages(null, entries.slice(0, 1), async () => null, { title: "Requerimiento X" }));
    expect(card.getPageCount()).toBe(1);
    const result = await PDFDocument.load(bytes);
    expect(result.getPageCount()).toBeGreaterThan(1);
  });
});
