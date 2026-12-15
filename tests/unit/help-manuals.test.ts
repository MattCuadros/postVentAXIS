import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { feedbackMail, feedbackSchema, MANUALS_BY_ROLE } from "@/lib/help";
import type { Role } from "@/types/domain";

describe("botón Ayuda", () => {
  it("cada perfil tiene su manual en PDF publicado en public/manuales", () => {
    for (const role of Object.keys(MANUALS_BY_ROLE) as Role[]) {
      expect(MANUALS_BY_ROLE[role].length).toBeGreaterThan(0);
      for (const manual of MANUALS_BY_ROLE[role]) {
        const file = join(process.cwd(), "public", manual.href);
        expect(existsSync(file), manual.href).toBe(true);
        expect(readFileSync(file).subarray(0, 4).toString()).toBe("%PDF");
      }
    }
    expect(MANUALS_BY_ROLE.ADMIN.map((manual) => manual.href)).toContain("/manuales/manual-tecnico.pdf");
  });

  it("valida el mensaje y arma el asunto con el tipo", () => {
    expect(feedbackSchema.safeParse({ kind: "ERROR", message: "corto", page: "/x", screenshot: null }).success).toBe(false);
    expect(feedbackSchema.safeParse({ kind: "MEJORA", message: "Poder filtrar por torre en la bandeja", page: "/encargado", screenshot: "data:text/html;base64,AAAA" }).success).toBe(false);
    const ok = feedbackSchema.parse({ kind: "ERROR", message: "Al guardar la visita aparece un error", page: "/encargado/tickets/t-1", screenshot: null });
    const mail = feedbackMail(ok, { name: "Ana", email: "ana@ejemplo.cl", roleLabel: "Jefe PostVenta" });
    expect(mail.subject).toBe("PostventAXIS · Reporte de error: Al guardar la visita aparece un error");
    expect(mail.paragraphs.join("\n")).toContain("/encargado/tickets/t-1");
  });
});
