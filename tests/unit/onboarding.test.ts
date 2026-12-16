import { describe, expect, it } from "vitest";
import {
  CHAPTERS_BY_ROLE, chaptersFor, dismissTour, emptyProgress, isTourActive, markChapter, parseProgress, pendingChapters,
  resolvedCount, restartTour, shouldWelcome,
} from "@/lib/onboarding";
import { ROLE_HOME } from "@/lib/role-home";
import type { Role } from "@/types/domain";

const ROLES = Object.keys(CHAPTERS_BY_ROLE) as Role[];

describe("capítulos por perfil", () => {
  it.each(ROLES)("%s tiene de 4 a 5 capítulos con ids únicos y pantallas de su sección", (role) => {
    const chapters = chaptersFor(role);
    expect(chapters.length).toBeGreaterThanOrEqual(4);
    expect(chapters.length).toBeLessThanOrEqual(5);
    expect(new Set(chapters.map((chapter) => chapter.id)).size).toBe(chapters.length);
    for (const chapter of chapters) {
      expect(chapter.steps.length).toBeGreaterThan(0);
      expect(chapter.href === "/perfil" || chapter.href.startsWith(ROLE_HOME[role])).toBe(true);
    }
  });
});

describe("avance del recorrido", () => {
  it("sin avance guardado da la bienvenida; al empezar ya no", () => {
    expect(shouldWelcome(null)).toBe(true);
    expect(shouldWelcome(emptyProgress())).toBe(false);
    expect(isTourActive(emptyProgress(), "ENCARGADO")).toBe(true);
  });

  it("cada capítulo se marca o se salta y con el último termina", () => {
    const role: Role = "GERENTE";
    let progress = emptyProgress();
    const ids = chaptersFor(role).map((chapter) => chapter.id);
    progress = markChapter(progress, role, ids[0], "SALTADO");
    expect(resolvedCount(progress, role)).toBe(1);
    expect(pendingChapters(progress, role)[0].id).toBe(ids[1]);
    for (const id of ids.slice(1)) progress = markChapter(progress, role, id, "HECHO", new Date("2026-12-15T12:00:00Z"));
    expect(progress.finishedAt).toBe("2026-12-15T12:00:00.000Z");
    expect(isTourActive(progress, role)).toBe(false);
  });

  it("«Ya conozco la app» lo cierra y Ayuda lo reabre (desde cero si ya terminó)", () => {
    const dismissed = dismissTour(null);
    expect(shouldWelcome(dismissed)).toBe(false);
    expect(isTourActive(dismissed, "ADMIN")).toBe(false);
    const half = dismissTour(markChapter(emptyProgress(), "ADMIN", "indicadores", "HECHO"));
    expect(restartTour(half, "ADMIN")).toMatchObject({ dismissed: false, chapters: { indicadores: "HECHO" } });
    const done = chaptersFor("ADMIN").reduce((acc, chapter) => markChapter(acc, "ADMIN", chapter.id, "HECHO"), emptyProgress());
    expect(restartTour(done, "ADMIN")).toEqual(emptyProgress());
  });

  it("descarta datos guardados mal formados", () => {
    expect(parseProgress(null)).toBeNull();
    expect(parseProgress([1])).toBeNull();
    expect(parseProgress({ chapters: { a: "HECHO", b: "OTRO" }, dismissed: "si" })).toEqual({ version: 1, chapters: { a: "HECHO" }, dismissed: false, finishedAt: null });
  });
});
