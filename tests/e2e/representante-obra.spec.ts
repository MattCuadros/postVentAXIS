import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("el superadministrador agrega el representante de una obra", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras/p-bosque");
  const card = page.getByRole("region", { name: "Representante de la obra" });
  await expect(card.getByText("Sin representante registrado")).toBeVisible();
  await card.getByRole("button", { name: "Agregar representante" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog.getByText("Indica al menos un teléfono o un correo.", { exact: true })).toBeVisible();

  await dialog.getByLabel("Nombre").fill("Juan Pérez");
  await dialog.getByLabel("Cargo (opcional)").fill("Presidente del comité");
  await dialog.getByLabel("Teléfono").fill("9 1111 2222");
  await dialog.getByLabel("Correo").fill("comite@losrobles.cl");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Guardamos a Juan Pérez como representante de Condominio Los Robles.")).toBeVisible();
  await expect(card.getByText("Juan Pérez")).toBeVisible();
  await expect(card.getByRole("link", { name: "+56 9 1111 2222" })).toHaveAttribute("href", "tel:+56911112222");
  await expect(card.getByRole("link", { name: "comite@losrobles.cl" })).toHaveAttribute("href", "mailto:comite@losrobles.cl");
});

test("el encargado ve el representante en el requerimiento; el propietario no", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-2");
  await expect(page.getByText("Patricia Lagos")).toBeVisible();
  await expect(page.getByRole("link", { name: "+56 9 5555 1212" })).toBeVisible();

  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario/tickets/t-2");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await expect(page.getByText("Patricia Lagos")).toHaveCount(0);
});

test("una obra que está solo en el navegador ofrece pasarla a datos reales (requiere sesión real)", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras/p-bosque");
  const section = page.getByRole("region", { name: "Obra solo en este navegador" });
  await expect(section.getByText("Esta obra está solo en este navegador")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await section.getByRole("button", { name: "Pasar a datos reales" }).click();
  await expect(section.getByText("Para pasarla a datos reales, ingresa con tu cuenta (Google o correo y contraseña), no desde la pantalla de pruebas.")).toBeVisible();
});
