import { describe, expect, it } from "vitest";
import { ingresosByDay, latestRows, originSlices, REPORT_OTHER_COLOR, REPORT_PALETTE, santiagoDay, shortDayLabel } from "@/lib/zone-stats-report";

const row = (folio: string, project: string, createdAt: string, category = "Sanitarias") => ({ folio, project, unit: "101", category, createdAt, status: "INGRESADO" });

describe("datos del informe PDF", () => {
  it("ordena los últimos requerimientos y respeta el límite de la hoja", () => {
    const rows = [row("A-1", "Oro", "2026-12-01T12:00:00Z"), row("A-3", "Oro", "2026-12-06T12:00:00Z"), row("A-2", "Oro", "2026-12-03T12:00:00Z")];
    expect(latestRows(rows, 2).map((item) => item.folio)).toEqual(["A-3", "A-2"]);
    expect(latestRows(rows, 0)).toEqual([]);
  });

  it("agrupa por día de Chile, no de UTC", () => {
    // 02:00 UTC del 7 de diciembre todavía es 6 de diciembre en Santiago (UTC-3 en verano).
    expect(santiagoDay("2026-12-07T02:00:00Z")).toBe("2026-12-06");
    expect(shortDayLabel("2026-11-26")).toMatch(/^jue\.? 26-11$/);
  });

  it("apila por obra las últimas fechas con ingresos, con color fijo por obra", () => {
    const rows = [
      row("O-1", "Oro Olímpico", "2026-12-06T15:00:00Z"), row("O-2", "Oro Olímpico", "2026-12-06T16:00:00Z"),
      row("I-1", "Inbest", "2026-12-05T15:00:00Z"),
      row("P-1", "PDI", "2026-11-26T15:00:00Z"), row("P-2", "PDI", "2026-11-26T16:00:00Z"), row("P-3", "PDI", "2026-11-26T17:00:00Z"),
    ];
    const { series, bars } = ingresosByDay(rows, 10);
    expect(bars.map((bar) => [bar.day, bar.total])).toEqual([["2026-11-26", 3], ["2026-12-05", 1], ["2026-12-06", 2]]);
    expect(series.map((item) => [item.name, item.total, item.color])).toEqual([
      ["PDI", 3, REPORT_PALETTE[0]], ["Oro Olímpico", 2, REPORT_PALETTE[1]], ["Inbest", 1, REPORT_PALETTE[2]],
    ]);
    expect(bars[2].counts).toEqual([0, 2, 0]);
    expect(ingresosByDay(rows, 2).bars.map((bar) => bar.day)).toEqual(["2026-12-05", "2026-12-06"]);
  });

  it("agrupa desde la séptima obra en 'Otras obras'", () => {
    const rows = Array.from({ length: 8 }, (_, index) => row(`F-${index}`, `Obra ${index}`, "2026-12-06T15:00:00Z"));
    const { series, bars } = ingresosByDay(rows);
    expect(series).toHaveLength(7);
    expect(series[6]).toMatchObject({ name: "Otras obras", total: 2, color: REPORT_OTHER_COLOR });
    expect(bars[0].total).toBe(8);
  });

  it("muestra los cinco orígenes más frecuentes y agrupa el resto", () => {
    const slices = originSlices([
      { label: "Sanitarias", count: 10 }, { label: "Ventanas", count: 4 }, { label: "Pisos", count: 3 }, { label: "Muros", count: 2 },
      { label: "Pintura", count: 1 }, { label: "Techo", count: 1 }, { label: "Otros", count: 0 },
    ]);
    expect(slices.map((slice) => [slice.label, slice.count])).toEqual([["Sanitarias", 10], ["Ventanas", 4], ["Pisos", 3], ["Muros", 2], ["Pintura", 1], ["Otros orígenes", 1]]);
    expect(slices.reduce((sum, slice) => sum + slice.share, 0)).toBeCloseTo(1);
    expect(originSlices([])).toEqual([]);
  });
});
