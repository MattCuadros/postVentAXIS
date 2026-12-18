import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authUser: null as { id: string } | null, profile: null as unknown, slot: "OK" as "OK" | "LIMITE" | "ERROR", sendMail: vi.fn(async () => true) }));
vi.mock("@/lib/route-session", () => ({
  routeSession: async () => ({ user: mocks.authUser, supabase: { rpc: async () => ({ data: mocks.profile, error: null }) } }),
  sameOrigin: (request: Request) => request.headers.get("origin") === new URL(request.url).origin,
  takeMailSlot: async () => mocks.slot,
}));
vi.mock("@/lib/mailer", () => ({ isMailConfigured: () => true, sendMail: mocks.sendMail }));
import { POST } from "@/app/api/feedback/route";

function request(origin = "http://localhost") {
  return new Request("http://localhost/api/feedback", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ kind: "ERROR", message: "La bandeja no carga en el teléfono.", page: "/encargado", screenshot: null }) });
}

describe("POST /api/feedback", () => {
  afterEach(() => { mocks.authUser = null; mocks.profile = null; mocks.slot = "OK"; mocks.sendMail.mockClear(); });

  it("envía con sesión real activa", async () => {
    mocks.authUser = { id: "auth-1" };
    mocks.profile = { id: "real-1", name: "Rodrigo", email: "rperez@axisdc.cl", phone: "", role: "ENCARGADO", zone_ids: [], project_ids: [], active: true };
    expect(await (await POST(request())).json()).toEqual({ ok: true });
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ replyTo: "rperez@axisdc.cl" }));
  });

  it("sin sesión real (pantalla de pruebas) no envía desde el servidor: la interfaz abre el correo", async () => {
    const response = await POST(request());
    expect(await response.json()).toMatchObject({ reason: "NO_DISPONIBLE" });
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });

  it("respeta el límite por hora de la base de datos y rechaza otro origen", async () => {
    mocks.authUser = { id: "auth-1" };
    mocks.profile = { id: "real-1", name: "Rodrigo", email: "rperez@axisdc.cl", phone: "", role: "ENCARGADO", zone_ids: [], project_ids: [], active: true };
    mocks.slot = "LIMITE";
    expect((await POST(request())).status).toBe(429);
    expect((await POST(request("https://otro.example"))).status).toBe(403);
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
});
