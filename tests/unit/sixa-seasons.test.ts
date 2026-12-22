import { describe, expect, it } from "vitest";
import { celebratedYear, seasonFor } from "@/lib/sixa-seasons";

describe("campañas de Sixa", () => {
  it.each([
    ["NAVIDAD", "2026-11-22", "2026-12-25"],
    ["ANO_NUEVO", "2026-12-26", "2027-01-15"],
    ["PLAYA", "2027-01-16", "2027-02-28"],
    ["COLEGIO", "2027-03-01", "2027-03-16"],
    ["PASCUA", "2027-03-17", "2027-04-17"],
    ["OTONO", "2027-04-18", "2027-06-20"],
    ["INVIERNO", "2027-06-21", "2027-08-31"],
    ["FIESTAS_PATRIAS", "2027-09-01", "2027-09-30"],
    ["HALLOWEEN", "2027-10-01", "2027-10-31"],
  ])("%s va del %s al %s", (season, first, last) => {
    expect(seasonFor(first)).toBe(season);
    expect(seasonFor(last)).toBe(season);
  });

  it("solo del 1 al 21 de noviembre no hay campaña, también en año bisiesto", () => {
    const without: string[] = [];
    for (let time = Date.UTC(2028, 0, 1); time < Date.UTC(2029, 0, 1); time += 86_400_000) {
      const iso = new Date(time).toISOString().slice(0, 10);
      if (!seasonFor(iso)) without.push(iso);
    }
    expect(without).toHaveLength(21);
    expect(without[0]).toBe("2028-11-01");
    expect(without[20]).toBe("2028-11-21");
  });

  it("celebra el año que viene en diciembre y el actual en enero", () => {
    expect(celebratedYear("2026-12-31")).toBe(2027);
    expect(celebratedYear("2027-01-05")).toBe(2027);
  });
});
