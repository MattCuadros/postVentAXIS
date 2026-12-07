import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { loginAs } from "./helpers";

const REF = "sjidudkwvoehmzlexldi";
const PENDING = [
  { id: "r-1", email: "carla.plaza@gmail.com", name: "Carla Plaza", phone: "+56 9 1234 5678", verified: true, createdAt: "2026-12-07T10:00:00Z" },
  { id: "r-2", email: "pedro.soto@correo.cl", name: "Pedro Soto", phone: "+56 9 2222 3333", verified: false, createdAt: "2026-12-07T11:00:00Z" },
];

/** Sesión real simulada (cookie de Supabase) con `pending` solicitudes de acceso por resolver. */
async function realSession(context: BrowserContext, page: Page, pending: unknown[]) {
  const user = { id: "00000000-0000-4000-8000-000000000003", aud: "authenticated", role: "authenticated", email: "admin@axisdc.cl", app_metadata: { provider: "google" }, user_metadata: {} };
  const session = { access_token: "token-de-prueba", refresh_token: "refresco", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await context.addCookies([{ name: `sb-${REF}-auth-token`, value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), url: "http://localhost:3100" }]);
  await page.route("**/auth/v1/user", (route) => route.fulfill({ json: user }));
  await page.route("**/rest/v1/rpc/**", (route) =>
    route.request().url().endsWith("/list_access_requests")
      ? route.fulfill({ json: pending })
      : route.fulfill({ status: 503, json: { message: "sin servidor en la prueba" } }),
  );
}

test("el menú del superadministrador destaca Usuarios cuando hay solicitudes de acceso", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await realSession(context, page, PENDING);
  await page.goto("/admin");
  const usuarios = page.getByRole("link", { name: "Usuarios: 2 solicitudes de acceso pendientes" });
  await expect(usuarios.first()).toBeVisible();
  await expect(usuarios.first()).toContainText("2");
});

test("el encargado ve el distintivo en Solicitudes", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await realSession(context, page, PENDING.slice(0, 1));
  await page.goto("/encargado");
  await expect(page.getByRole("link", { name: "Solicitudes: 1 solicitud de acceso pendiente" }).first()).toBeVisible();
});

test("sin solicitudes pendientes no hay distintivo", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await realSession(context, page, []);
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "Usuarios", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /solicitudes de acceso pendientes/ })).toHaveCount(0);
});
