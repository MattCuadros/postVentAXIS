import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookieValues: new Map<string, string>(), sendMail: vi.fn(), authUser: null as { id: string } | null, profile: null as unknown, slot: "OK" as "OK" | "LIMITE" | "ERROR", slotKinds: [] as string[] }));
vi.mock("@/lib/route-session", () => ({
  routeSession: async () => ({ user: mocks.authUser, supabase: { rpc: async () => ({ data: mocks.profile, error: null }) } }),
  sameOrigin: (request: Request) => request.headers.get("origin") === new URL(request.url).origin,
  takeMailSlot: async (_supabase: unknown, kind: string) => { mocks.slotKinds.push(kind); return mocks.slot; },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (key: string) => ({ value: mocks.cookieValues.get(key) }) }) }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: mocks.sendMail }) } }));
import { POST } from "@/app/api/reports/email/route";

const originalEnv = { ...process.env };
const pdf = Buffer.from("%PDF-1.7 simulated pdf").toString("base64");
const SMTP = { REPORT_SMTP_HOST: "smtp.test", REPORT_SMTP_USER: "user", REPORT_SMTP_PASS: "pass", REPORT_FROM: "PostventAXIS <postventa@axisdc.cl>" };
function request(to: string[], origin = "http://localhost") {
  return new Request("http://localhost/api/reports/email", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ to, subject: "Resumen", text: "Informe", attachment: { filename: "informe.pdf", content: pdf } }) });
}
function signInAs(role: string, email = "rperez@axisdc.cl") {
  mocks.authUser = { id: "auth-1" };
  mocks.profile = { id: "real-1", name: "Rodrigo", email, phone: "", role, zone_ids: [], project_ids: [], active: true };
}

describe("POST /api/reports/email", () => {
  beforeEach(() => { mocks.sendMail.mockResolvedValue({}); });
  afterEach(() => { process.env = { ...originalEnv }; mocks.cookieValues.clear(); mocks.sendMail.mockReset(); mocks.authUser = null; mocks.profile = null; mocks.slot = "OK"; mocks.slotKinds = []; });

  it("acepta la sesión real de un Coordinador del directorio y descuenta un envío de su límite", async () => {
    signInAs("ADMIN", "admin@axisdc.cl");
    Object.assign(process.env, SMTP, { REPORT_ALLOWED_DOMAINS: "axisdc.cl" });
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.slotKinds).toEqual(["INFORME"]);
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ replyTo: "admin@axisdc.cl", attachments: [expect.objectContaining({ contentType: "application/pdf" })] }));
  });

  it("rechaza una sesión real de propietario", async () => {
    signInAs("PROPIETARIO", "ana@correo.cl");
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ reason: "SIN_SESION" });
  });

  it("no envía con la cookie de un usuario de ejemplo (la puede fabricar cualquiera): responde NO_DISPONIBLE", async () => {
    mocks.cookieValues.set("pv_user_id", "u-enc-centro"); mocks.cookieValues.set("pv_role", "ENCARGADO");
    Object.assign(process.env, SMTP);
    const response = await POST(request(["cualquiera@gmail.com"]));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ reason: "NO_DISPONIBLE" });
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });

  it("rechaza llamadas desde otro sitio", async () => {
    signInAs("ENCARGADO");
    Object.assign(process.env, SMTP);
    expect((await POST(request(["destino@axisdc.cl"], "https://otro-sitio.example"))).status).toBe(403);
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });

  it("rechaza dominio ajeno y más de cinco destinatarios", async () => {
    signInAs("ENCARGADO");
    process.env.REPORT_ALLOWED_DOMAINS = "axisdc.cl";
    expect((await POST(request(["afuera@example.com"]))).status).toBe(400);
    expect((await POST(request(Array.from({ length: 6 }, (_, i) => `u${i}@axisdc.cl`)))).status).toBe(400);
  });

  it("sin REPORT_ALLOWED_DOMAINS acepta cualquier dominio", async () => {
    signInAs("GERENTE");
    delete process.env.REPORT_ALLOWED_DOMAINS;
    Object.assign(process.env, SMTP);
    const response = await POST(request(["cliente@gmail.com", "inmobiliaria@empresa.cl"]));
    expect(await response.json()).toEqual({ ok: true });
  });

  it("responde NO_DISPONIBLE sin SMTP configurado, sin gastar el límite", async () => {
    signInAs("ENCARGADO");
    for (const key of Object.keys(SMTP)) delete process.env[key];
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(await response.json()).toMatchObject({ reason: "NO_DISPONIBLE" });
    expect(mocks.slotKinds).toEqual([]);
  });

  it("con el límite por hora agotado (contado en la base de datos) no envía", async () => {
    signInAs("ENCARGADO");
    Object.assign(process.env, SMTP);
    mocks.slot = "LIMITE";
    const response = await POST(request(["destino@axisdc.cl"]));
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ reason: "LIMITE" });
    mocks.slot = "ERROR";
    expect((await POST(request(["destino@axisdc.cl"]))).status).toBe(502);
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
});
