import { describe, expect, it } from "vitest";
import { createdOnOrAfter, inboxQuery, parseInboxFilters } from "@/lib/inbox-filters";

describe("filtros de la bandeja en la URL", () => {
  it("arma y lee el enlace del indicador", () => {
    const query = inboxQuery({ status: "TODOS", zoneId: "z-centro", categoryId: "c-puertas", from: "2026-12-01", projectType: "RETAIL", hideExamples: true });
    expect(query).toBe("?estado=TODOS&zona=z-centro&origen=c-puertas&desde=2026-12-01&tipo=RETAIL&ejemplos=no");
    expect(parseInboxFilters(new URLSearchParams(query))).toEqual({ status: "TODOS", zoneId: "z-centro", categoryId: "c-puertas", from: "2026-12-01", projectType: "RETAIL", hideExamples: true });
  });

  it("sin parámetros muestra los abiertos, e ignora una fecha inválida", () => {
    expect(parseInboxFilters(new URLSearchParams(""))).toMatchObject({ status: "ABIERTOS", from: "" });
    expect(parseInboxFilters(new URLSearchParams("desde=ayer")).from).toBe("");
    expect(inboxQuery({ status: "ABIERTOS" })).toBe("");
  });

  it("compara la fecha de ingreso por día", () => {
    expect(createdOnOrAfter("2026-12-01T15:00:00Z", "2026-12-01")).toBe(true);
    expect(createdOnOrAfter("2026-11-20T15:00:00Z", "2026-12-01")).toBe(false);
    expect(createdOnOrAfter("2026-11-20T15:00:00Z", "")).toBe(true);
  });
});
