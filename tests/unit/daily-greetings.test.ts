import { describe, expect, it } from "vitest";
import { GREETINGS, greetingFor, greetingText, hasDailyGreeting, PURPOSE } from "@/lib/daily-greetings";

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const isWeekend = (iso: string) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());

describe("saludo diario de Sixa", () => {
  it("tiene 100 mensajes distintos, todos con nombre y con un tema del propósito", () => {
    expect(new Set(GREETINGS.map((item) => item.text)).size).toBe(100);
    for (const { text, theme } of GREETINGS) {
      expect(text).toContain("{nombre}");
      expect(greetingText({ text, theme }, "Ana Soto", "2026-12-22")).not.toMatch(/[{}]/);
      expect(PURPOSE.some((part) => part.theme === theme)).toBe(true);
    }
    expect(PURPOSE.map((part) => part.text).join("")).toBe("Construimos cambios que trascienden para el futuro sostenible de nuestra sociedad.");
  });

  it("usa el primer nombre y el día de la semana de la fecha", () => {
    expect(greetingText(GREETINGS[0], "Ana Soto", "2026-12-22")).toBe("¡Hola Ana! Espero que hoy tengas un maravilloso martes. Recuerda sonreír y todo será mejor.");
  });

  it("de lunes a viernes no repite hasta pasar por los 100, y nunca dos días seguidos", () => {
    for (const user of ["u-admin", "u-enc-centro"]) {
      const days = Array.from({ length: 140 }, (_, index) => addDays("2026-12-21", index));
      const workdays = days.filter((day) => !isWeekend(day));
      expect(workdays).toHaveLength(100);
      expect(new Set(workdays.map((day) => greetingFor(user, day).text)).size).toBe(100);
      for (let i = 1; i < days.length; i++) expect(greetingFor(user, days[i])).not.toBe(greetingFor(user, days[i - 1]));
    }
  });

  it("lo ve el equipo Axis, no los propietarios", () => {
    expect(hasDailyGreeting("PROPIETARIO")).toBe(false);
    for (const role of ["ADMIN", "ENCARGADO", "SUPERVISOR", "GERENTE", "ADMIN_OBRA"] as const) expect(hasDailyGreeting(role)).toBe(true);
  });
});
