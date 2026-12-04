import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { loginAs } from "./helpers";

const REF = "sjidudkwvoehmzlexldi";

/** Sesión de Google simulada (cookie de Supabase) para una persona que aún no está en el directorio. */
async function googleSession(context: BrowserContext, page: Page) {
  const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "carla.plaza@gmail.com", user_metadata: { full_name: "Carla Plaza" }, app_metadata: { provider: "google" } };
  const session = { access_token: "token-de-prueba", refresh_token: "refresco", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  await context.addCookies([{ name: `sb-${REF}-auth-token`, value, url: "http://localhost:3100" }]);
  await page.route("**/auth/v1/user", (route) => route.fulfill({ json: user }));
  await page.route("**/auth/v1/logout**", (route) => route.fulfill({ status: 204, body: "" }));
}

test("solicitud de acceso con código: teléfono, código al correo y confirmación", async ({ page, context }) => {
  await googleSession(context, page);
  await page.route("**/api/verification/config", (route) => route.fulfill({ json: { enabled: true } }));
  let started: { purpose?: string; phone?: string } = {};
  await page.route("**/api/verification/start", (route) => {
    started = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true, sentTo: "ca***@gmail.com", phone: "+56 9 1234 5678" } });
  });
  let attempts = 0;
  await page.route("**/api/verification/confirm", (route) => {
    attempts += 1;
    return attempts === 1
      ? route.fulfill({ status: 400, json: { ok: false, reason: "INCORRECTO", remaining: 4 } })
      : route.fulfill({ json: { ok: true } });
  });

  await page.goto("/solicitud");
  await expect(page.getByText("carla.plaza@gmail.com", { exact: false }).first()).toBeVisible();
  await page.getByLabel("Teléfono").fill("12345");
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByText("Escribe un teléfono chileno de 9 dígitos, por ejemplo +56 9 1234 5678.")).toBeVisible();

  await page.getByLabel("Teléfono").fill("9 1234 5678");
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByText(/Te enviamos un código de 6 dígitos a ca\*\*\*@gmail\.com/)).toBeVisible();
  expect(started).toEqual({ purpose: "SOLICITUD", phone: "+56 9 1234 5678" });

  await page.getByLabel("Código de verificación").fill("111111");
  await page.getByRole("button", { name: "Confirmar código" }).click();
  await expect(page.getByText("El código no coincide. Te quedan 4 intentos.")).toBeVisible();
  await page.getByLabel("Código de verificación").fill("123456");
  await page.getByRole("button", { name: "Confirmar código" }).click();
  await expect(page.getByText(/confirmamos tu correo y tu teléfono, y enviamos tu solicitud/)).toBeVisible();
});

test("sin verificación configurada, la solicitud se envía con el teléfono igual", async ({ page, context }) => {
  await googleSession(context, page);
  await page.route("**/api/verification/config", (route) => route.fulfill({ json: { enabled: false } }));
  let sent: { phone?: string } = {};
  await page.route("**/api/access/request", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/solicitud");
  await page.getByLabel("Teléfono").fill("+56912345678");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByText(/Listo: enviamos tu solicitud al superadministrador/)).toBeVisible();
  expect(sent).toEqual({ phone: "+56 9 1234 5678" });
});

test("sin sesión de Google, /solicitud lleva al ingreso", async ({ page }) => {
  await page.goto("/solicitud");
  await expect(page.getByText("Para solicitar acceso, ingresa primero con tu cuenta de Google o con tu correo y contraseña.")).toBeVisible();
});

/** PNG de 2×1 px (rojo y azul) para probar el recorte de la foto de perfil. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGP4zwAE/wEHAAH/4iOeWQAAAABJRU5ErkJggg==",
  "base64",
);

test("Mi perfil: el teléfono solo cambia con código al correo y la foto se sube", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado");
  await page.getByRole("button", { name: /Menú/ }).first().click();
  await page.getByRole("menuitem", { name: "Mi perfil" }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();

  // Sin sesión real no hay a dónde enviar el código: no se ofrece el formulario.
  await page.getByRole("button", { name: "Cambiar teléfono" }).click();
  await expect(page.getByText(/se cambia confirmando un código que enviamos a tu correo registrado/)).toBeVisible();
  await expect(page.getByLabel("Teléfono")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Guardar teléfono" })).toHaveCount(0);

  await page.getByLabel("Elegir foto de perfil").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Guardamos tu foto de perfil.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cambiar foto" })).toBeVisible();
  await page.getByRole("button", { name: "Quitar" }).click();
  await expect(page.getByText("Quitamos tu foto de perfil.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Subir foto" })).toBeVisible();
});
