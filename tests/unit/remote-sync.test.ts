import { describe, expect, it } from "vitest";
import { duplicateReason, planSync, remoteSyncMessage, RemoteSyncError, type RemoteSnapshot } from "@/data/remote";
import { createSeedState, localPart, mergeRemote, reducer, type DataState } from "@/data/store";
import type { Project, Ticket, Unit, User } from "@/types/domain";

const admin: User = { id: "r-admin", name: "Ana", email: "ana@axisdc.cl", phone: "1", role: "ADMIN", zoneIds: [], projectIds: [], active: true };
const encargado: User = { ...admin, id: "r-enc", name: "Eva", email: "eva@axisdc.cl", role: "ENCARGADO", zoneIds: ["z-centro"] };
const project: Project = { id: "r-p", name: "Obra Real", code: "REA", type: "HABITACIONAL_ALTURA", zoneId: "z-centro", address: "x", commune: "y", location: { lat: -33, lng: -70 } };
const unit: Unit = { id: "r-u", projectId: "r-p", type: "DEPARTAMENTO", tower: "A", floor: 3, number: "301", ownerId: null, provisionalDeliveryDate: null, municipalReceptionDate: null, deliveryDate: null };
const ticket: Ticket = {
  id: "r-t", folio: "REA-0001-C", unitId: "r-u", categoryId: "c-otros", reportedCategoryId: "c-otros", room: "Baño", description: "Filtración",
  status: "INGRESADO", media: [], createdById: "r-enc", encargadoId: "r-enc", crewId: null, visitDate: null, visitTime: null,
  scheduledDate: null, scheduledTime: null, rejectionReason: null, externalRefs: [], documents: [], specialCase: null,
  createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z",
};
const snapshot: RemoteSnapshot = {
  zones: [], categories: [], users: [admin, encargado], projects: [project], units: [unit], crews: [], tickets: [ticket],
  statusHistory: [{ id: "r-h", ticketId: "r-t", from: null, to: "INGRESADO", changedById: "r-enc", comment: null, actorCapacity: null, createdAt: ticket.createdAt }],
  unitResponsibles: [],
};

function withRemote(): DataState {
  return mergeRemote(createSeedState(), snapshot);
}

describe("datos reales en el estado", () => {
  it("mezcla lo leído de Supabase sin tocar los datos de ejemplo, y lo reemplaza en la siguiente lectura", () => {
    const seed = createSeedState();
    const state = withRemote();
    expect(state.tickets).toHaveLength(seed.tickets.length + 1);
    expect(state.remote?.tickets).toEqual(["r-t"]);
    const reread = mergeRemote(state, { ...snapshot, tickets: [{ ...ticket, status: "EN_REVISION" }] });
    expect(reread.tickets.filter((item) => item.id === "r-t").map((item) => item.status)).toEqual(["EN_REVISION"]);
    const signedOut = mergeRemote(state, null);
    expect(signedOut.tickets).toHaveLength(seed.tickets.length);
    expect(signedOut.remote).toBeUndefined();
  });

  it("en el navegador solo se guarda lo de ejemplo", () => {
    const local = localPart(withRemote());
    expect(local.tickets.some((item) => item.id === "r-t")).toBe(false);
    expect(local.users.some((item) => item.id === "r-admin")).toBe(false);
    expect(local.remote).toBeUndefined();
  });
});

describe("qué cambios van a Supabase", () => {
  it("una transición de un requerimiento real envía el requerimiento y su historial", () => {
    const prev = withRemote();
    const next = reducer(prev, { type: "TRANSITION_TICKET", ticketId: "r-t", to: "EN_REVISION", changedById: "r-enc", changedAt: "2026-12-02T10:00:00.000Z", historyId: "r-h2" });
    const pending = planSync(prev, next)!;
    expect(pending.payload.tickets?.map((item) => item.id)).toEqual(["r-t"]);
    expect(pending.payload.statusHistory?.map((item) => item.id)).toEqual(["r-h2"]);
    expect(pending.payload.users).toBeUndefined();
  });

  it("lo que pasa con datos de ejemplo no se envía", () => {
    const prev = withRemote();
    const example = prev.tickets.find((item) => item.id !== "r-t" && item.status === "INGRESADO")!;
    const next = reducer(prev, { type: "TRANSITION_TICKET", ticketId: example.id, to: "EN_REVISION", changedById: "u-enc-centro", changedAt: "2026-12-02T10:00:00.000Z", historyId: "x-h" });
    expect(planSync(prev, next)).toBeNull();
  });

  it("una obra nueva es real, con sus unidades y requerimientos", () => {
    const prev = withRemote();
    const newProject = { ...project, id: "r-p2", code: "RE2" };
    const next = reducer(prev, { type: "CREATE_PROJECT", project: newProject });
    expect(planSync(prev, next)?.payload.projects?.map((item) => item.id)).toEqual(["r-p2"]);
    const withUnit = reducer(next, { type: "CREATE_UNIT", unit: { ...unit, id: "r-u2", projectId: "r-p2" } });
    expect(planSync({ ...next, remote: { ...next.remote!, projects: [...next.remote!.projects, "r-p2"] } }, withUnit)?.payload.units?.map((item) => item.id)).toEqual(["r-u2"]);
  });

  it("un requerimiento real no puede usar un equipo de ejemplo", () => {
    const prev = withRemote();
    const exampleCrew = prev.crews[0];
    const next = reducer(
      reducer(prev, { type: "TRANSITION_TICKET", ticketId: "r-t", to: "EN_REVISION", changedById: "r-enc", changedAt: "2026-12-02T10:00:00.000Z", historyId: "h1" }),
      { type: "TRANSITION_TICKET", ticketId: "r-t", to: "VISITA_INSPECTIVA", changedById: "r-enc", changedAt: "2026-12-02T11:00:00.000Z", historyId: "h2", changes: { visitDate: "2026-12-03" } },
    );
    const assigned = reducer(next, { type: "TRANSITION_TICKET", ticketId: "r-t", to: "ASIGNADO", changedById: "r-enc", changedAt: "2026-12-02T12:00:00.000Z", historyId: "h3", changes: { crewId: exampleCrew.id } });
    expect(() => planSync(next, assigned)).toThrow(RemoteSyncError);
  });

  it("el Jefe PostVenta avanza un requerimiento ingresado por alguien que su perfil no puede ver", () => {
    // load_state no le entrega al Coordinador (r-admin): solo se ve a sí mismo y a los propietarios de su zona.
    const prev = mergeRemote(createSeedState(), { ...snapshot, users: [encargado], tickets: [{ ...ticket, createdById: "r-admin", encargadoId: null }] });
    const next = reducer(prev, { type: "TRANSITION_TICKET", ticketId: "r-t", to: "EN_REVISION", changedById: "r-enc", changedAt: "2026-12-02T10:00:00.000Z", historyId: "h1", changes: { encargadoId: "r-enc" } });
    expect(planSync(prev, next)?.payload.tickets).toMatchObject([{ id: "r-t", status: "EN_REVISION", createdById: "r-admin", encargadoId: "r-enc" }]);
  });

  it("el propietario da su conformidad aunque no vea al encargado ni al equipo", () => {
    const owner: User = { ...admin, id: "r-own", role: "PROPIETARIO" };
    const prev = mergeRemote(createSeedState(), {
      ...snapshot, users: [owner], units: [{ ...unit, ownerId: "r-own" }],
      tickets: [{ ...ticket, status: "EN_RECEPCION", createdById: "r-admin", encargadoId: "r-enc", crewId: "r-crew" }],
    });
    const next = reducer(prev, { type: "TRANSITION_TICKET", ticketId: "r-t", to: "CERRADO", changedById: "r-own", changedAt: "2026-12-02T10:00:00.000Z", historyId: "h1" });
    expect(planSync(prev, next)?.payload.tickets).toMatchObject([{ id: "r-t", status: "CERRADO" }]);
  });

  it("cambiar el encargado a una persona de ejemplo se sigue rechazando", () => {
    const prev = withRemote();
    const next = reducer(prev, { type: "TRANSITION_TICKET", ticketId: "r-t", to: "EN_REVISION", changedById: "r-enc", changedAt: "2026-12-02T10:00:00.000Z", historyId: "h1", changes: { encargadoId: "u-enc-centro" } });
    expect(() => planSync(prev, next)).toThrow(RemoteSyncError);
  });

  it("las fotos locales se suben y quedan referenciadas en Supabase Storage", () => {
    const prev = withRemote();
    const photo = { id: "m-1", url: "data:image/jpeg;base64,AAAA", type: "IMAGE" as const, durationSeconds: null, stage: "VISITA" as const, uploadedById: "r-enc", createdAt: "2026-12-02T10:00:00.000Z" };
    const next = reducer(prev, { type: "TRANSITION_TICKET", ticketId: "r-t", to: "EN_REVISION", changedById: "r-enc", changedAt: "2026-12-02T10:00:00.000Z", historyId: "h1", changes: { media: [photo] } });
    const pending = planSync(prev, next)!;
    expect((pending.payload.tickets![0] as Ticket).media[0].url).toBe("sb:media/m-1");
    expect(pending.uploads.map((item) => item.path)).toEqual(["media/m-1"]);
  });

  it("quitar un responsable real se envía como borrado", () => {
    const responsible = { id: "r-resp", unitId: "r-u", userId: "r-admin", relation: "REPRESENTANTE" as const, relationNote: null, canSignConformity: true, createdAt: "2026-12-01T10:00:00.000Z", createdById: "r-admin" };
    const prev = mergeRemote(createSeedState(), { ...snapshot, unitResponsibles: [responsible] });
    const next = { ...prev, unitResponsibles: prev.unitResponsibles.filter((item) => item.id !== "r-resp") };
    expect(planSync(prev, next)?.payload.deleted).toEqual({ unitResponsibles: ["r-resp"] });
  });
});

describe("datos repetidos que rechaza Supabase", () => {
  it("distingue el código de obra, la unidad y el correo", () => {
    expect(duplicateReason('duplicate key value violates unique constraint "projects_code_key"')).toBe("CODIGO_OBRA_DUPLICADO");
    expect(duplicateReason('duplicate key value violates unique constraint "units_project_id_tower_floor_number_key"')).toBe("UNIDAD_DUPLICADA");
    expect(duplicateReason('duplicate key value violates unique constraint "users_email_lower_uq"')).toBe("CORREO_DUPLICADO");
    expect(duplicateReason("CORREO_DUPLICADO: ana@demo.cl")).toBe("CORREO_DUPLICADO");
    expect(duplicateReason('duplicate key value violates unique constraint "tickets_folio_key"')).toBe("DUPLICADO");
  });

  it("un código de obra repetido no se informa como correo", () => {
    const message = remoteSyncMessage(new RemoteSyncError("CODIGO_OBRA_DUPLICADO"));
    expect(message).toContain("código");
    expect(message).not.toContain("correo");
  });
});
