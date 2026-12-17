import { describe, expect, it } from "vitest";
import { capsulesFor, formatDuration, groupByStage, parseCapsule, stageLabel, type TrainingCapsule } from "@/lib/capsules";

const row = (id: string, stage: number, position: number, roles: string[]) => ({
  id, stage, position, title: `Cápsula ${id}`, roles, video_path: `etapa${stage}/${id}.mp4`, poster_path: `etapa${stage}/${id}.jpg`, duration_seconds: 75,
});

const capsules = [
  row("2-01", 2, 1, ["ADMIN"]),
  row("1-02", 1, 2, ["ENCARGADO", "ADMIN"]),
  row("1-01", 1, 1, ["ENCARGADO", "ADMIN"]),
].map(parseCapsule) as TrainingCapsule[];

describe("cápsulas de capacitación", () => {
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
    expect(stageLabel(5)).toBe("Etapa 5");
  });

  it("muestra la duración en minutos y segundos", () => {
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(59)).toBe("0:59");
    expect(formatDuration(null)).toBe("");
  });
});
