import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

// un-mir-quincho es un espacio común del Edificio Mirador Central (datos de ejemplo). u-prop-9 es
// administradora del comité de esa obra; u-prop-1 es titular de Torre A 704 en la misma obra.

test("el comité ve el espacio común de su obra; un titular de la misma obra no", async ({ page, context }) => {
  await loginAs(context, "u-prop-9", "PROPIETARIO");
  await page.goto("/propietario/nuevo");
  await expect(page.getByText("Espacio común: Quincho junto a la piscina (piso -1)")).toBeVisible();

  await context.clearCookies();
  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario/nuevo");
  await expect(page.getByText("Edificio Mirador Central").first()).toBeVisible();
  await expect(page.getByText(/Quincho/)).toHaveCount(0);
});

test("al agregar un espacio común a la obra se pide el lugar, no un propietario", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras/p-mirador");
  await page.getByRole("button", { name: "Agregar unidad" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Tipo").selectOption("ESPACIO_COMUN");
  await expect(dialog.getByLabel("Lugar específico")).toBeVisible();
  await expect(dialog.getByLabel("Propietario", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Piso").fill("1");
  await dialog.getByLabel("Lugar específico").fill("Sala multiuso");
  await dialog.getByRole("button", { name: "Agregar unidad" }).click();
  await expect(page.getByText("Espacio común · piso 1").first()).toBeVisible();
});
