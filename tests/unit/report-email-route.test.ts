import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookieValues: new Map<string, string>(), sendMail: vi.fn(), authUser: null as { id: string } | null, profile: null as unknown }));
vi.mock("@/lib/route-session", () => ({
  routeSession: async () => ({ user: mocks.authUser, supabase: { rpc: async () => ({ data: mocks.profile, error: null }) } }),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (key: string) => ({ value: mocks.cookieValues.get(key) }) }) }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: mocks.sendMail }) } }));
import { POST } from "@/app/api/reports/email/route";

const originalEnv = { ...process.env };
const pdf = Buffer.from("%PDF-1.7 simulated pdf").toString("base64");
function request(to: string[]) { return new Request("http://localhost/api/reports/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to, subject: "Resumen", text: "Informe", attachment: { filename: "informe.pdf", content: pdf } }) }); }

describe("POST /api/reports/email", () => {
  afterEach(() => { process.env = { ...originalEnv }; mocks.cookieValues.clear(); mocks.sendMail.mockReset(); mocks.authUser = null; mocks.profile = null; });
  it("acepta la sesión real de un superadministrador del directorio (no solo usuarios de ejemplo)", async () => {
    mocks.authUser = { id: "auth-1" };
    mocks.profile = { id: "real-admin", name: "Matías", email: "admin@axisdc.cl", phone: "", role: "ADMIN", zone_ids: [], project_ids: [], active: true };
    Object.assign(process.env, { REPORT_SMTP_HOST: "smtp.test", REPORT_SMTP_USER: "user", REPORT_SMTP_PASS: "pass", REPORT_FROM: "PostventAXIS <postventa@axisdc.cl>", REPORT_ALLOWED_DOMAINS: "axisdc.cl" });
    mocks.sendMail.mockResolvedValue({});
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ replyTo: "admin@axisdc.cl" }));
  });
  it("rechaza una sesión real de propietario", async () => {
    mocks.authUser = { id: "auth-2" };
    mocks.profile = { id: "real-prop", name: "Ana", email: "ana@correo.cl", phone: "", role: "PROPIETARIO", zone_ids: [], project_ids: [], active: true };
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ reason: "SIN_SESION" });
  });
  it("requiere sesión encargada/admin", async () => {
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(response.status).toBe(401);
  });
  it("rechaza dominio ajeno y más de cinco destinatarios", async () => {
    mocks.cookieValues.set("pv_user_id", "u-enc-centro"); mocks.cookieValues.set("pv_role", "ENCARGADO");
    process.env.REPORT_ALLOWED_DOMAINS = "axisdc.cl";
    expect((await POST(request(["afuera@example.com"]))).status).toBe(400);
    expect((await POST(request(Array.from({ length: 6 }, (_, i) => `u${i}@axisdc.cl`)))).status).toBe(400);
  });
  it("sin REPORT_ALLOWED_DOMAINS acepta cualquier dominio", async () => {
    mocks.cookieValues.set("pv_user_id", "u-enc-centro"); mocks.cookieValues.set("pv_role", "ENCARGADO");
    delete process.env.REPORT_ALLOWED_DOMAINS;
    Object.assign(process.env, { REPORT_SMTP_HOST: "smtp.test", REPORT_SMTP_USER: "user", REPORT_SMTP_PASS: "pass", REPORT_FROM: "PostventAXIS <postventa@axisdc.cl>" });
    mocks.sendMail.mockResolvedValue({});
    const response = await POST(request(["cliente@gmail.com", "inmobiliaria@empresa.cl"]));
    expect(await response.json()).toEqual({ ok: true });
  });
  it("responde NO_DISPONIBLE sin SMTP configurado", async () => {
    mocks.cookieValues.set("pv_user_id", "u-enc-centro"); mocks.cookieValues.set("pv_role", "ENCARGADO");
    for (const key of ["REPORT_SMTP_HOST", "REPORT_SMTP_USER", "REPORT_SMTP_PASS", "REPORT_FROM"]) delete process.env[key];
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(await response.json()).toMatchObject({ reason: "NO_DISPONIBLE" });
  });
  it("envía el adjunto PDF usando el transporte simulado", async () => {
    mocks.cookieValues.set("pv_user_id", "u-enc-centro"); mocks.cookieValues.set("pv_role", "ENCARGADO");
    Object.assign(process.env, { REPORT_SMTP_HOST: "smtp.test", REPORT_SMTP_USER: "user", REPORT_SMTP_PASS: "pass", REPORT_FROM: "PostventAXIS <mcuadros@axisdc.cl>", REPORT_ALLOWED_DOMAINS: "axisdc.cl" });
    mocks.sendMail.mockResolvedValue({});
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ replyTo: "rperez@demo.cl", attachments: [expect.objectContaining({ contentType: "application/pdf" })] }));
  });
});
