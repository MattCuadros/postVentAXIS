import { describe, expect, it } from "vitest";
import { createSeedState, reducer } from "@/data/store";
import {
  closingDocumentLink,
  parseDriveLink,
  BASE_CLOSING_ITEMS,
  canDeleteClosingDocument,
  canImportSubcontracts,
  canUploadClosing,
  type ClosingDocument,
  closingItemId,
  closingProgress,
  closingProjectsFor,
  itemState,
} from "@/lib/closing";
import { cleanRut, parseSubcontractSheet, planCrewUpsert, SUBCONTRACT_HEADERS, subcontractTemplateRows } from "@/lib/subcontract-import";

const seed = createSeedState();
const user = (id: string) => seed.users.find((item) => item.id === id)!;
const project = (id: string) => seed.projects.find((item) => item.id === id)!;

function doc(partial: Partial<ClosingDocument>): ClosingDocument {
  return {
    id: crypto.randomUUID(), projectId: "p-mirador", itemId: "planos-as-built", fileName: "planos.pdf", size: 1000, file: "local:x", remote: false,
    uploadedById: "u-admin-obra", uploadedAt: "2026-12-01T12:00:00Z", status: "CARGADO", reviewComment: null, reviewedById: null, reviewedAt: null,
    ...partial,
  };
}

describe("checklist de cierre de obra", () => {
  it("calcula el estado de cada documento", () => {
    expect(itemState([], undefined)).toBe("PENDIENTE");
    expect(itemState([doc({ status: "OBSERVADO" })], undefined)).toBe("OBSERVADO");
    expect(itemState([doc({ status: "OBSERVADO" }), doc({ status: "CARGADO" })], undefined)).toBe("CARGADO");
    expect(itemState([doc({ status: "CARGADO" }), doc({ status: "APROBADO" })], undefined)).toBe("APROBADO");
    expect(itemState([], { projectId: "p-mirador", itemId: "x", reason: "Sin ascensores", markedById: "u-admin", markedAt: "" })).toBe("NO_APLICA");
  });

  it("calcula el avance solo con los documentos activos y de esa obra", () => {
    const items = BASE_CLOSING_ITEMS.map((item) => (item.id === "actas-entrega" ? { ...item, active: false } : item));
    const progress = closingProgress("p-mirador", items, [
      doc({ itemId: "planos-as-built", status: "APROBADO" }),
      doc({ itemId: "manual-uso", status: "CARGADO" }),
      doc({ itemId: "garantias-equipos", status: "OBSERVADO" }),
      doc({ itemId: "actas-entrega", status: "APROBADO" }),
      doc({ projectId: "p-bosque", itemId: "protocolos-calidad", status: "APROBADO" }),
    ], [{ projectId: "p-mirador", itemId: "recepcion-municipal", reason: "En trámite DOM", markedById: "u-admin", markedAt: "" }]);
    expect(progress).toEqual({ total: 7, done: 2, toReview: 1, observed: 1, pending: 3, percent: 29 });
  });

  it("acota las obras y los permisos por perfil", () => {
    expect(closingProjectsFor(user("u-admin"), seed.projects)).toHaveLength(seed.projects.length);
    expect(closingProjectsFor(user("u-admin-obra"), seed.projects).map(({ id }) => id)).toEqual(["p-mirador"]);
    expect(closingProjectsFor(user("u-enc-centro"), seed.projects).every((item) => item.zoneId === "z-centro")).toBe(true);
    expect(closingProjectsFor(user("u-prop-1"), seed.projects)).toEqual([]);

    expect(canUploadClosing(user("u-admin-obra"), "p-mirador")).toBe(true);
    expect(canUploadClosing(user("u-admin-obra"), "p-bosque")).toBe(false);
    expect(canUploadClosing(user("u-enc-centro"), "p-mirador")).toBe(false);
    expect(canDeleteClosingDocument(user("u-admin-obra"), doc({ status: "APROBADO" }))).toBe(false);
    expect(canDeleteClosingDocument(user("u-admin"), doc({ status: "APROBADO" }))).toBe(true);
    expect(canImportSubcontracts(user("u-enc-centro"), project("p-mirador"))).toBe(true);
    expect(canImportSubcontracts(user("u-enc-centro"), project("p-bosque"))).toBe(false);
    expect(canImportSubcontracts(user("u-admin-obra"), project("p-mirador"))).toBe(false);
  });

  it("arma el id de un documento nuevo desde su nombre", () => {
    expect(closingItemId("Planos de clima y ventilación")).toBe("planos-de-clima-y-ventilacion");
  });
});

describe("registro de subcontratos", () => {
  it("valida el RUT con dígito verificador y lo formatea", () => {
    expect(cleanRut("76123456-0")).toBe("76.123.456-0");
    expect(cleanRut("76.123.456-1")).toBeNull();
    expect(cleanRut("12.345.678-5")).toBe("12.345.678-5");
  });

  it("lee la plantilla: encuentra el encabezado, ignora la fila de ejemplo y resuelve la obra", () => {
    const matrix = [
      ...subcontractTemplateRows(project("p-mirador")),
      ["Pinturas del Sur SpA", "12.345.678-5", "Pintura", "Ana Pérez", "912345678", "ana@pinturas.cl", "MIR", "30-11-2026", "6,1", "a", "Sí"],
      ["Muebles Ejemplo", "", "Muebles", "", "", "", "", "", "", "", ""],
      ["Malo Ltda.", "11.111.111-2", "Gasfitería", "", "123", "x", "ZZZ", "31-02-2026", "9", "E", "tal vez"],
    ];
    const result = parseSubcontractSheet(matrix, seed.projects, project("p-mirador"));
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      name: "Pinturas del Sur SpA", rut: "12.345.678-5", phone: "+56 9 1234 5678", email: "ana@pinturas.cl", projectId: "p-mirador",
      evaluation: { date: "2026-11-30", grade: 6.1, category: "A", recommended: true },
    });
    expect(result.rows[1]).toMatchObject({ name: "Muebles Ejemplo", rut: null, projectId: "p-mirador", evaluation: null });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain("Malo Ltda.");
    expect(result.errors[0]).toContain("RUT");
    expect(result.errors[0]).toContain("ZZZ");
    expect(result.warnings.some((message) => message.includes("sin RUT"))).toBe(true);
  });

  it("rechaza una planilla sin el encabezado", () => {
    expect(parseSubcontractSheet([["Nombre", "Correo"]], seed.projects, null).errors[0]).toContain("encabezado");
    expect(parseSubcontractSheet([[...SUBCONTRACT_HEADERS]], seed.projects, null).errors[0]).toContain("no tiene subcontratos");
  });

  it("crea los nuevos y actualiza los existentes sin borrar datos ni obras", () => {
    const matrix = [
      [...SUBCONTRACT_HEADERS],
      ["Ventanas del Pacífico Ltda.", "", "Ventanas", "", "", "ventas@vdp.cl", "ROB", "", "5,0", "C", "No"],
      ["Pinturas del Sur SpA", "12.345.678-5", "Pintura", "Ana Pérez", "912345678", "", "MIR", "", "", "", ""],
      ["Pinturas del Sur SpA", "12.345.678-5", "Pintura", "", "", "", "ROB", "", "", "", ""],
    ];
    const parsed = parseSubcontractSheet(matrix, seed.projects, null);
    let next = 0;
    const plan = planCrewUpsert(parsed.rows, seed.crews, seed.projects, () => `nuevo-${++next}`);
    expect(plan.created).toBe(1);
    expect(plan.updated).toBe(1);
    const ventanas = plan.crews.find((crew) => crew.id === "w-sub-ventanas")!;
    expect(ventanas).toMatchObject({ contactName: "Marcela Vidal", phone: "+56 9 7777 7777", email: "ventas@vdp.cl", specialty: "Ventanas", zoneId: "z-centro" });
    expect(ventanas.projectIds).toEqual(["p-mirador", "p-bosque"]);
    expect(ventanas.evaluation).toEqual({ date: null, grade: 5, category: "C", recommended: false });
    const pinturas = plan.crews.find((crew) => crew.id === "nuevo-1")!;
    expect(pinturas).toMatchObject({ type: "SUBCONTRATO", zoneId: "z-centro", contactName: "Ana Pérez", projectIds: ["p-mirador", "p-bosque"] });

    const state = reducer(seed, { type: "UPSERT_CREWS", crews: plan.crews });
    expect(state.crews).toHaveLength(seed.crews.length + 1);
    expect(state.crews.find((crew) => crew.id === "w-sub-ventanas")?.email).toBe("ventas@vdp.cl");
  });
});

describe("enlaces de Google Drive del cierre de obra", () => {
  it("acepta archivos, carpetas y documentos de Google", () => {
    expect(parseDriveLink("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing")).toMatchObject({ ok: true, kind: "ARCHIVO", id: "1AbCdEfGhIjKlMnOp" });
    expect(parseDriveLink(" https://drive.google.com/drive/folders/0B1xYzAbCdEfGh?usp=drive_link ")).toMatchObject({ ok: true, kind: "CARPETA" });
    expect(parseDriveLink("https://drive.google.com/drive/u/0/folders/0B1xYzAbCdEfGh")).toMatchObject({ ok: true, kind: "CARPETA" });
    expect(parseDriveLink("https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp")).toMatchObject({ ok: true, kind: "ARCHIVO" });
    expect(parseDriveLink("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit#gid=0")).toMatchObject({ ok: true, kind: "PLANILLA" });
    expect(parseDriveLink("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit")).toMatchObject({ ok: true, kind: "DOCUMENTO" });
  });

  it("rechaza otros sitios, http y enlaces sin archivo", () => {
    expect(parseDriveLink("").ok).toBe(false);
    expect(parseDriveLink("planos.pdf").ok).toBe(false);
    expect(parseDriveLink("http://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view").ok).toBe(false);
    expect(parseDriveLink("https://dropbox.com/s/abc/planos.pdf").ok).toBe(false);
    expect(parseDriveLink("https://drive.google.com.evil.cl/file/d/1AbCdEfGhIjKlMnOp").ok).toBe(false);
    expect(parseDriveLink("https://drive.google.com/drive/my-drive").ok).toBe(false);
  });

  it("distingue un enlace de un archivo subido", () => {
    expect(closingDocumentLink({ file: "link:https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view" })).toBe("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view");
    expect(closingDocumentLink({ file: "sb:cierre/p-1/x" })).toBeNull();
  });
});
