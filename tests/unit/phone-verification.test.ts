import { describe, expect, it } from "vitest";
import { accessRequestMail } from "@/lib/mailer";
import { normalizePhone } from "@/lib/phone";
import { codeMail, generateCode, hashCode, maskEmail } from "@/lib/verification";
import { decideRoute } from "@/proxy";

describe("teléfono chileno", () => {
  it("normaliza lo que la persona escribe al formato +56 9 1234 5678", () => {
    for (const input of ["912345678", "9 1234 5678", "+56912345678", "+56 9 1234 5678", "56-9-1234-5678", "(09) 1234 5678"]) {
      expect(normalizePhone(input)).toBe("+56 9 1234 5678");
    }
    expect(normalizePhone("+56 2 2345 6789")).toBe("+56 2 2345 6789");
  });

  it("rechaza números incompletos, extranjeros o con letras", () => {
    for (const input of ["", "12345", "+1 415 555 0100", "9123456789", "+56 1 1234 5678", "nueve"]) {
      expect(normalizePhone(input)).toBeNull();
    }
  });
});

describe("códigos de verificación", () => {
  it("son de 6 dígitos", () => {
    for (let index = 0; index < 50; index += 1) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("el hash queda ligado a la persona y al propósito", () => {
    const base = hashCode("123456", "user-1", "TELEFONO");
    expect(hashCode(" 123456 ", "user-1", "TELEFONO")).toBe(base);
    expect(hashCode("123456", "user-2", "TELEFONO")).not.toBe(base);
    expect(hashCode("123456", "user-1", "SOLICITUD")).not.toBe(base);
    expect(base).not.toContain("123456");
  });

  it("el correo con el código no revela más de lo necesario", () => {
    expect(maskEmail("cplaza@axisdc.cl")).toBe("cp***@axisdc.cl");
    const mail = codeMail("cplaza@axisdc.cl", "654321", "SOLICITUD");
    expect(mail.to).toEqual(["cplaza@axisdc.cl"]);
    expect(mail.subject).toContain("654321");
    expect(mail.paragraphs.join(" ")).toContain("Vence en 10 minutos");
  });

  it("el aviso al superadministrador incluye el teléfono y si se verificó", () => {
    const verified = accessRequestMail("Carla", "c@axisdc.cl", "https://x", { number: "+56 9 1234 5678", verified: true });
    expect(verified.paragraphs.join(" ")).toContain("Teléfono: +56 9 1234 5678 (correo y teléfono confirmados con código)");
    const unverified = accessRequestMail("Carla", "c@axisdc.cl", "https://x", { number: "+56 9 1234 5678", verified: false });
    expect(unverified.paragraphs.join(" ")).toContain("(sin verificar)");
  });
});

describe("rutas de solicitud y perfil", () => {
  it("/solicitud se abre sin usuario en la app (con la sesión de Google)", () => {
    expect(decideRoute("/solicitud", undefined, undefined, false)).toEqual({ action: "next" });
    expect(decideRoute("/solicitud", undefined, undefined, true)).toEqual({ action: "next" });
  });

  it("/perfil está disponible para todos los perfiles, pero no sin sesión", () => {
    for (const role of ["PROPIETARIO", "ENCARGADO", "ADMIN_OBRA", "ADMIN"]) {
      expect(decideRoute("/perfil", "u-1", role, true)).toEqual({ action: "next" });
    }
    expect(decideRoute("/perfil", undefined, undefined, true)).toEqual({ action: "redirect", to: "/login" });
  });
});
