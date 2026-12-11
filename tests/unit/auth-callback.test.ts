import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ link: { status: "OK", id: "u-real", role: "ENCARGADO" } as unknown }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => undefined }) }));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: () => ({
    auth: { exchangeCodeForSession: async () => ({ error: null }), signOut: async () => ({}) },
    rpc: async (name: string) => ({ data: name === "link_google_user" ? mocks.link : { status: "PENDIENTE", phone: "+56 9 1111 2222" }, error: null }),
  }),
}));
import { GET } from "@/app/auth/callback/route";

describe("vuelta del ingreso con Google", () => {
  it("lleva directo a la sección del perfil y deja las cookies de sesión (sin pasar por /auth/listo)", async () => {
    const response = await GET(new Request("https://app.test/auth/callback?code=abc"));
    expect(response.headers.get("location")).toBe("https://app.test/encargado");
    const cookies = response.headers.getSetCookie().join("\n");
    expect(cookies).toContain("pv_user_id=u-real");
    expect(cookies).toContain("pv_role=ENCARGADO");
  });

  it("si la cuenta no está activa, vuelve al ingreso con el motivo", async () => {
    mocks.link = { status: "INACTIVO" };
    const response = await GET(new Request("https://app.test/auth/callback?code=abc"));
    expect(response.headers.get("location")).toBe("https://app.test/login?error=INACTIVO");
  });
});
