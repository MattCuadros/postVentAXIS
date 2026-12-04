import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("crear cuenta: valida, envía a Supabase y pide confirmar el correo", async ({ page }) => {
  let body: { email?: string; password?: string; data?: { full_name?: string; phone?: string } } = {};
  let redirect = "";
  await page.route("**/auth/v1/signup**", (route) => {
    body = route.request().postDataJSON();
    redirect = new URL(route.request().url()).searchParams.get("redirect_to") ?? "";
    return route.fulfill({ json: { id: "00000000-0000-4000-8000-000000000002", email: body.email, identities: [{}] } });
  });

  await page.goto("/login");
  await page.getByRole("link", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/registro$/);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Escribe tu nombre y apellido.")).toBeVisible();

  await page.getByLabel("Nombre y apellido").fill("Carla Plaza");
  await page.getByLabel("Correo").fill("Carla.Plaza@Gmail.com");
  await page.getByLabel("Teléfono").fill("9 1234 5678");
  await page.getByLabel("Contraseña", { exact: true }).fill("solo-letras");
  await page.getByLabel("Repite la contraseña").fill("solo-letras");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Incluye al menos un número.")).toBeVisible();

  await page.getByLabel("Contraseña", { exact: true }).fill("clave1234");
  await page.getByLabel("Repite la contraseña").fill("clave1234");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText(/Te enviamos un enlace a carla\.plaza@gmail\.com para confirmar tu correo/)).toBeVisible();
  expect(body).toMatchObject({ email: "carla.plaza@gmail.com", password: "clave1234", data: { full_name: "Carla Plaza", phone: "+56 9 1234 5678" } });
  expect(redirect).toMatch(/\/auth\/callback\?origen=registro$/);
});

test("recuperar contraseña: envía el enlace sin revelar si la cuenta existe", async ({ page }) => {
  let email = "";
  await page.route("**/auth/v1/recover**", (route) => {
    email = route.request().postDataJSON().email;
    return route.fulfill({ json: {} });
  });
  await page.goto("/login");
  await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();
  await expect(page).toHaveURL(/\/restablecer$/);
  await page.getByLabel("Correo").fill("persona@correo.cl");
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText(/Si persona@correo\.cl tiene una cuenta con contraseña, te enviamos un enlace/)).toBeVisible();
  expect(email).toBe("persona@correo.cl");
});

test("enlace vencido o abierto en otro navegador", async ({ page }) => {
  await page.goto("/auth/callback?origen=clave");
  await expect(page).toHaveURL(/\/restablecer\?error=ENLACE$/);
  await expect(page.getByText("El enlace ya no es válido o se abrió en otro navegador. Pide uno nuevo.")).toBeVisible();
  await page.goto("/auth/callback?origen=registro");
  await expect(page.getByText("Confirmamos tu correo. Ingresa con tu correo y contraseña para continuar.")).toBeVisible();
});

test("encargado: Solicitudes en el menú (con la sesión de pruebas solo informa)", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado");
  await page.getByRole("link", { name: "Solicitudes" }).first().click();
  await expect(page.getByRole("heading", { name: "Solicitudes de acceso" })).toBeVisible();
  await expect(page.getByText("Las solicitudes de acceso se ven al ingresar con tu cuenta (no desde la pantalla de pruebas).")).toBeVisible();
});
