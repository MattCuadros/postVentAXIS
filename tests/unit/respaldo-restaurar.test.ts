import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { FORMATO, generarSql, leerCopia, resumen } from "../../scripts/respaldo/restaurar.mjs";

const copia = {
  formato: FORMATO,
  creado: "2026-12-28T15:00:00Z",
  datos: {
    tickets: [
      { id: "t1", folio: "OBR-0001-C", description: "Filtración en 'cocina'" },
      { id: "t2", folio: "OBR-0002-C", description: "Otra" },
    ],
    ticket_status_history: [{ id: "h1", ticket_id: "t1" }, { id: "h2", ticket_id: "t2" }],
    user_zones: [{ user_id: "u1", zone_id: "z1" }],
  },
  esquema: {
    tipos: [], secuencias: [], tablas: ["create table public.tickets (id text);"], indices: [], funciones: [], disparadores: [], politicas: [], permisos: [], publicaciones: [],
    restricciones: [
      "alter table public.tickets add constraint tickets_pkey PRIMARY KEY (id);",
      "alter table public.user_zones add constraint user_zones_pkey PRIMARY KEY (user_id, zone_id);",
    ],
    buckets: [{ id: "postventa", public: false, file_size_limit: 1, allowed_mime_types: null }],
  },
};

describe("recuperación del respaldo diario", () => {
  it("lee la copia comprimida o sin comprimir y rechaza otros archivos", () => {
    const texto = Buffer.from(JSON.stringify(copia));
    expect(leerCopia(gzipSync(texto))).toEqual(copia);
    expect(leerCopia(texto)).toEqual(copia);
    expect(() => leerCopia(Buffer.from("{}"))).toThrow("no es una copia");
    expect(resumen(copia)).toContain("2  tickets");
  });

  it("repone un requerimiento con su historial sin tocar lo existente", () => {
    const sql = generarSql(copia, "faltantes", { tablas: ["tickets", "ticket_status_history"], ids: ["t1"] });
    expect(sql).toContain("Filtración en ''cocina''");
    expect(sql).toContain('"id":"h1"');
    expect(sql).not.toContain('"id":"t2"');
    expect(sql).not.toContain("delete from public.\"tickets\"");
    expect(sql.match(/on conflict do nothing/g)).toHaveLength(2);
  });

  it("reemplaza por llave primaria y exige decir qué tablas", () => {
    expect(generarSql(copia, "reemplazar", { tablas: ["tickets"] })).toContain('on conflict (id) do update set "folio" = excluded."folio"');
    expect(generarSql(copia, "reemplazar", { tablas: ["user_zones"] })).toContain("on conflict (user_id, zone_id) do nothing");
    expect(() => generarSql(copia, "reemplazar")).toThrow("--tablas");
    expect(() => generarSql(copia, "faltantes", { tablas: ["otra"] })).toThrow("no tiene la tabla");
    expect(() => generarSql(copia, "completo", { ids: ["t1"] })).toThrow("recupera todo");
  });

  it("todo va en una transacción que comprueba las referencias antes de confirmar", () => {
    for (const modo of ["completo", "nuevo"]) {
      const sql = generarSql(copia, modo);
      expect(sql).toMatch(/^-- .*\nbegin;/);
      expect(sql.trimEnd().endsWith("commit;")).toBe(true);
      expect(sql).toContain("Recuperación cancelada");
    }
    expect(generarSql(copia, "nuevo")).toContain("create table public.tickets");
    expect(generarSql(copia, "completo")).not.toContain("create table");
  });
});
