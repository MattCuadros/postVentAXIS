import { describe, expect, it } from "vitest";
import {
  CAPSULE_ROLES, capsulesFor, formatDuration, groupByStage, ONBOARDING_HREF, onboardingProgress, parseCapsule, parseProgressByUser, progressFromCounts, reachedSeen, stageLabel, type TrainingCapsule,
} from "@/lib/capsules";

const row = (id: string, stage: number, position: number, roles: string[]) => ({
  id, stage, position, title: `Cápsula ${id}`, roles, video_path: `etapa${stage}/${id}.mp4`, poster_path: `etapa${stage}/${id}.jpg`, duration_seconds: 75,
});

const capsules = [
  row("2-01", 2, 1, ["ADMIN"]),
  row("1-02", 1, 2, ["ENCARGADO", "ADMIN"]),
  row("1-01", 1, 1, ["ENCARGADO", "ADMIN"]),
].map(parseCapsule) as TrainingCapsule[];

describe("cápsulas del Onboarding", () => {
  it("lee las filas de Supabase y descarta las incompletas", () => {
    expect(capsules[0]).toMatchObject({ id: "2-01", videoPath: "etapa2/2-01.mp4", posterPath: "etapa2/2-01.jpg", durationSeconds: 75, roles: ["ADMIN"] });
    expect(parseCapsule({ id: "x", stage: 1, position: 1, title: "Sin video" })).toBeNull();
    expect(parseCapsule(null)).toBeNull();
    expect(parseCapsule({ ...row("1-03", 1, 3, ["ADMIN"]), poster_path: null, duration_seconds: null })).toMatchObject({ posterPath: null, durationSeconds: null });
  });

  it("el Jefe PostVenta ve solo la etapa 1; el Coordinador ve ambas, en orden", () => {
    expect(capsulesFor(capsules, "ENCARGADO").map((capsule) => capsule.id)).toEqual(["1-01", "1-02"]);
    expect(capsulesFor(capsules, "ADMIN").map((capsule) => capsule.id)).toEqual(["1-01", "1-02", "2-01"]);
    expect(capsulesFor(capsules, "PROPIETARIO")).toEqual([]);
  });

  it("agrupa por etapa y nombra cada etapa", () => {
    const groups = groupByStage(capsulesFor(capsules, "ADMIN"));
    expect(groups.map((group) => [group.stage, group.capsules.length])).toEqual([[1, 2], [2, 1]]);
    expect(stageLabel(1)).toBe("Etapa 1 · Jefe PostVenta");
    expect(stageLabel(2)).toBe("Etapa 2 · Coordinador");
    expect(stageLabel(3)).toBe("Etapa 3 · Propietario o administrador");
    expect(stageLabel(4)).toBe("Etapa 4 · Gerente");
    expect(stageLabel(5)).toBe("Etapa 5 · Encargado de postventa");
    expect(stageLabel(6)).toBe("Etapa 6 · Administrador de obra");
    expect(stageLabel(7)).toBe("Etapa 7");
  });

  it("muestra la duración en minutos y segundos", () => {
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(59)).toBe("0:59");
    expect(formatDuration(null)).toBe("");
  });

  it("una cápsula queda vista al llegar al 90 % del video", () => {
    expect(reachedSeen(89, 100)).toBe(false);
    expect(reachedSeen(90, 100)).toBe(true);
    expect(reachedSeen(10, Number.NaN)).toBe(false);
    expect(reachedSeen(0, 0)).toBe(false);
  });

  it("calcula el avance del Onboarding sobre las cápsulas del perfil", () => {
    const own = capsulesFor(capsules, "ENCARGADO");
    expect(onboardingProgress(own, new Set())).toEqual({ seen: 0, total: 2, percent: 0, complete: false });
    // Una cápsula de otra etapa no suma al avance del Jefe PostVenta.
    expect(onboardingProgress(own, new Set(["1-01", "2-01"]))).toEqual({ seen: 1, total: 2, percent: 50, complete: false });
    expect(onboardingProgress(own, new Set(["1-01", "1-02"]))).toMatchObject({ percent: 100, complete: true });
    expect(onboardingProgress([], new Set(["1-01"]))).toMatchObject({ total: 0, complete: false });
  });

  it("el Onboarding vive en la pantalla de cada perfil que lo tiene", () => {
    expect(ONBOARDING_HREF.ADMIN).toBe("/admin/onboarding");
    expect(ONBOARDING_HREF.ENCARGADO).toBe("/encargado/onboarding");
    expect(ONBOARDING_HREF.PROPIETARIO).toBe("/propietario/onboarding");
    expect(ONBOARDING_HREF.GERENTE).toBe("/gerencia/onboarding");
    expect(ONBOARDING_HREF.SUPERVISOR).toBe("/supervisor/onboarding");
    // Desde 2026-12-24 el Administrador de obra tiene su etapa 6.
    expect(ONBOARDING_HREF.ADMIN_OBRA).toBe("/admin-obra/onboarding");
    expect(CAPSULE_ROLES).toContain("ADMIN_OBRA");
  });
});

describe("avance del Onboarding por usuario (lista de Usuarios)", () => {
  it("calcula el porcentaje sobre las cápsulas del perfil", () => {
    expect(progressFromCounts(5, 22)).toEqual({ seen: 5, total: 22, percent: 23, complete: false, lastSeenAt: null });
    expect(progressFromCounts(22, 22).complete).toBe(true);
  });

  it("un perfil sin cápsulas queda en total 0 (Sin onboarding)", () => {
    expect(progressFromCounts(0, 0)).toMatchObject({ total: 0, percent: 0, complete: false });
  });

  it("no pasa del 100 % ni acepta números inválidos", () => {
    expect(progressFromCounts(30, 12)).toMatchObject({ seen: 12, percent: 100, complete: true });
    expect(progressFromCounts(Number.NaN, -3)).toMatchObject({ seen: 0, total: 0 });
  });

  it("lee la respuesta de la base e ignora filas mal formadas", () => {
    const byUser = parseProgressByUser([
      { userId: "u-1", seen: 3, total: 12, lastSeenAt: "2026-12-18T13:00:00.000Z" },
      { userId: "u-2", seen: 0, total: 0, lastSeenAt: null },
      { seen: 1, total: 2 },
      null,
    ]);
    expect(byUser.size).toBe(2);
    expect(byUser.get("u-1")).toMatchObject({ percent: 25, lastSeenAt: "2026-12-18T13:00:00.000Z" });
    expect(byUser.get("u-2")?.total).toBe(0);
    expect(parseProgressByUser(null).size).toBe(0);
  });
});
