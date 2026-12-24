import { afterEach, describe, expect, it, vi } from "vitest";
import { accessApprovedMail, accessNotifyEmails, accessRequestMail, isMailConfigured, renderMail, sendMail } from "@/lib/mailer";

afterEach(() => vi.unstubAllEnvs());

describe("correos de solicitudes de acceso", () => {
  it("avisa a los Coordinadores (Matías y Carolina) quién quiere conectarse, con enlace a Usuarios", () => {
    const mail = accessRequestMail("Carla Plaza", "cplaza@axisdc.cl", "https://post-vent-axis.vercel.app");
    expect(mail.to).toEqual(["mcuadros@axisdc.cl", "cplaza@axisdc.cl"]);
    expect(mail.subject).toContain("cplaza@axisdc.cl");
    expect(mail.paragraphs[0]).toContain("Carla Plaza (cplaza@axisdc.cl)");
    expect(mail.link?.href).toBe("https://post-vent-axis.vercel.app/admin/usuarios");
  });

  it("los destinatarios del aviso se configuran con ACCESS_NOTIFY_EMAILS", () => {
    vi.stubEnv("ACCESS_NOTIFY_EMAILS", "a@axisdc.cl, b@axisdc.cl");
    expect(accessNotifyEmails()).toEqual(["a@axisdc.cl", "b@axisdc.cl"]);
  });

  it("al aprobar, avisa a la persona que ya puede ingresar con su correo", () => {
    const mail = accessApprovedMail("Carla Plaza", "cplaza@axisdc.cl", "https://post-vent-axis.vercel.app");
    expect(mail.to).toEqual(["cplaza@axisdc.cl"]);
    expect(mail.paragraphs.join(" ")).toContain("Ya puedes ingresar a PostventAXIS con tu correo cplaza@axisdc.cl");
    expect(mail.paragraphs[0]).toBe("Hola Carla:");
    expect(mail.link?.href).toBe("https://post-vent-axis.vercel.app/login");
  });

  it("el HTML escapa los datos de la persona y lleva la huincha de marca", () => {
    const { html, text } = renderMail({ paragraphs: ['<script>alert("x")</script>'], link: { label: "Ir", href: "https://x/login" } });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("#003399");
    expect(html).toContain("#FF6600");
    expect(text).toContain("Ir: https://x/login");
  });

  it("sin SMTP configurado no envía nada y no falla", async () => {
    vi.stubEnv("REPORT_SMTP_HOST", "");
    expect(isMailConfigured()).toBe(false);
    await expect(sendMail(accessApprovedMail(null, "x@axisdc.cl", "https://x"))).resolves.toBe(false);
  });
});
