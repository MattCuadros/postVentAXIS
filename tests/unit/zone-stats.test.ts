import { describe, expect, it } from "vitest";
import { createSeedState } from "@/data/store";
import { computeZoneStats, DEFAULT_FILTERS, rowsForStat, STAT_KEYS, statsPeriodStart, type StatsFilters } from "@/lib/zone-stats";

const NOW = new Date(2026, 8, 25, 15, 0); // 25-09-2026 15:00 local

describe("statsPeriodStart", () => {
  it("abre ventanas móviles que incluyen el día de hoy", () => {
    expect(statsPeriodStart("SEMANA", NOW)).toEqual(new Date(2026, 8, 19));
    expect(statsPeriodStart("DOS_SEMANAS", NOW)).toEqual(new Date(2026, 8, 12));
    expect(statsPeriodStart("MES", NOW)).toEqual(new Date(2026, 7, 26));
    expect(statsPeriodStart("TRIMESTRE", NOW)).toEqual(new Date(2026, 5, 26));
    expect(statsPeriodStart("TODO", NOW)).toBeNull();
  });
});

describe("computeZoneStats", () => {
  const state = createSeedState();
  const centro = new Set(state.projects.filter((project) => project.zoneId === "z-centro").map((project) => project.id));
  const centroUnits = new Set(state.units.filter((unit) => centro.has(unit.projectId)).map((unit) => unit.id));
  const sources = {
    tickets: state.tickets.filter((ticket) => centroUnits.has(ticket.unitId)),
    history: state.statusHistory,
    units: state.units,
    projects: state.projects,
    categories: state.categories,
    crews: state.crews,
  };
  const run = (filters: Partial<StatsFilters>) => computeZoneStats({ ...DEFAULT_FILTERS, ...filters }, sources);

  it("con todo el período cuenta todos los requerimientos de la zona", () => {
    const stats = run({ period: "TODO" });
    expect(stats.ingresados).toBe(sources.tickets.length);
    expect(stats.abiertos + stats.cerrados + stats.noProcede).toBe(stats.ingresados);
    expect(stats.byStatus.reduce((sum, row) => sum + row.count, 0)).toBe(stats.ingresados);
    expect(stats.byCategory.reduce((sum, row) => sum + row.count, 0)).toBe(stats.ingresados);
  });

  it("las ventanas más cortas nunca tienen más requerimientos que las largas", () => {
    const counts = (["SEMANA", "DOS_SEMANAS", "MES", "TRIMESTRE", "TODO"] as const).map((period) => run({ period }).ingresados);
    for (let index = 1; index < counts.length; index += 1) expect(counts[index]).toBeGreaterThanOrEqual(counts[index - 1]);
  });

  it("la tendencia por día suma lo mismo que los ingresados de la semana", () => {
    const stats = run({ period: "SEMANA" });
    expect(stats.trend).toHaveLength(7);
    expect(stats.trend.reduce((sum, row) => sum + row.ingresados, 0)).toBe(stats.ingresados);
  });

  it("cada columna de ingresados se reparte por obra, con un color distinto por obra", () => {
    const stats = run({ period: "TODO" });
    for (const row of stats.trend) {
      expect(Object.values(row.byProject).reduce((sum, count) => sum + count, 0)).toBe(row.ingresados);
      for (const key of Object.keys(row.byProject)) expect(stats.trendSeries.map((series) => series.key)).toContain(key);
    }
    const colors = stats.trendSeries.map((series) => series.color);
    expect(new Set(colors).size).toBe(colors.length);
    expect(stats.trendSeries.map((series) => series.name)).toEqual(expect.arrayContaining(stats.byProject.slice(0, 6).map((row) => row.label)));
  });

  it("los filtros acotan el resultado", () => {
    const all = run({ period: "TODO" });
    const open = run({ period: "TODO", status: "ABIERTOS" });
    expect(open.ingresados).toBe(all.abiertos);
    expect(open.rows.every((row) => !["CERRADO", "NO_PROCEDE"].includes(row.ticket.status))).toBe(true);

    const crewId = sources.tickets.find((ticket) => ticket.crewId)?.crewId ?? "";
    const byCrew = run({ period: "TODO", crewId });
    expect(byCrew.rows.every((row) => row.ticket.crewId === crewId)).toBe(true);
    expect(byCrew.ingresados).toBeLessThanOrEqual(all.ingresados);
  });

  it("calcula días hasta la visita por su estado destino y nunca devuelve duración negativa", () => {
    const ordered = run({ period: "TODO" }).rows.find((row) => row.ticket.id === "t-1")!;
    const reversedHistory = [...sources.history].toReversed();
    const reversed = computeZoneStats(
      { ...DEFAULT_FILTERS, period: "TODO" },
      { ...sources, history: reversedHistory },
    ).rows.find((row) => row.ticket.id === "t-1")!;
    const legacyOrderHistory = sources.history
      .map((entry) => entry.id === "h-4" ? { ...entry, createdAt: "2026-09-09T09:00:00Z" } : entry)
      .toSorted((left, right) => left.createdAt.localeCompare(right.createdAt));
    const legacyOrder = computeZoneStats(
      { ...DEFAULT_FILTERS, period: "TODO" },
      { ...sources, history: legacyOrderHistory },
    ).rows.find((row) => row.ticket.id === "t-1")!;
    const beforeCreation = computeZoneStats(
      { ...DEFAULT_FILTERS, period: "TODO" },
      {
        ...sources,
        history: sources.history.map((entry) => entry.id === "h-3"
          ? { ...entry, createdAt: "2026-09-01T00:00:00Z" }
          : entry),
      },
    ).rows.find((row) => row.ticket.id === "t-1")!;

    expect(reversed.daysToVisit).toBe(ordered.daysToVisit);
    expect(legacyOrder.daysToVisit).toBe(ordered.daysToVisit);
    expect(beforeCreation.daysToVisit).toBe(0);
  });

  it("cada indicador expone las mismas filas que su conteo con y sin filtros", () => {
    for (const filters of [{ period: "TODO" as const }, { period: "TODO" as const, zoneId: "z-centro", status: "ABIERTOS" as const }]) {
      const stats = run(filters);
      const counts = [stats.ingresados, stats.abiertos, stats.atrasados, stats.cerradosEnPeriodo, stats.rows.filter((row) => row.daysToVisit !== null).length, stats.rows.filter((row) => row.closedAt !== null).length, stats.enRecepcion, stats.noProcede];
      STAT_KEYS.forEach((key, index) => expect(rowsForStat(key, stats), key).toHaveLength(counts[index]!));
    }
  });

  it("incluye en cierres del período un ticket ingresado antes de la ventana", () => {
    const closed = sources.tickets.find((ticket) => ticket.status === "CERRADO");
    if (!closed) return;
    const old = { ...closed, createdAt: "2020-01-01T12:00:00.000Z" };
    const closeHistory = sources.history.filter((entry) => entry.ticketId === closed.id);
    const closedAt = closeHistory.findLast((entry) => entry.to === "CERRADO")?.createdAt ?? old.updatedAt;
    const custom = { ...sources, tickets: [old], history: closeHistory.map((entry) => entry.to === "CERRADO" ? { ...entry, createdAt: NOW.toISOString() } : entry) };
    const stats = computeZoneStats({ ...DEFAULT_FILTERS, period: "MES" }, custom, NOW);
    expect(new Date(old.createdAt).getTime()).toBeLessThan(stats.start!.getTime());
    expect(stats.closedInPeriodRows).toHaveLength(1);
    expect(rowsForStat("cerradosEnPeriodo", stats)).toHaveLength(stats.cerradosEnPeriodo);
    void closedAt;
  });
});
