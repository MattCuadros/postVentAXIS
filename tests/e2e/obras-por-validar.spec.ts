import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("el Jefe PostVenta crea una obra que queda por validar y el Coordinador la aprueba", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/obras");
  await page.getByRole("button", { name: "Nueva obra" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre de la obra").fill("Edificio Las Acacias");
  await dialog.getByLabel("Tipo de obra").selectOption({ label: "Habitacional altura" });
  await dialog.getByLabel("Código de obra").fill("ACA");
  // Solo puede elegir sus zonas.
  await expect(dialog.getByLabel("Zona").locator("option")).toHaveText(["Selecciona la zona", "Postventa Centro"]);
  await dialog.getByLabel("Zona").selectOption({ label: "Postventa Centro" });
  await dialog.getByLabel("Dirección").fill("Los Acacios 120");
  await dialog.getByLabel("Comuna").fill("Ñuñoa");
  await dialog.getByLabel("Ubicación").fill("-33.45, -70.6");
  await dialog.getByRole("button", { name: "Crear y enviar a validación" }).click();
  await expect(page.getByText(/enviada a validación del Coordinador/)).toBeVisible();

  await page.getByRole("link", { name: "Edificio Las Acacias · ACA" }).first().click();
  await expect(page.getByText("Obra pendiente de validación del Coordinador")).toBeVisible();
  // Puede cargar unidades mientras espera.
  await page.getByRole("button", { name: "Agregar unidad" }).click();
  const unitDialog = page.getByRole("dialog");
  await unitDialog.getByLabel("Torre").fill("A");
  await unitDialog.getByLabel("Piso").fill("1");
  await unitDialog.getByLabel("Número").fill("101");
  await unitDialog.getByRole("button", { name: /Agregar|Guardar|Crear/ }).last().click();
  await expect(page.getByText("Torre A 101")).toBeVisible();

  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  await expect(page.getByRole("link", { name: "Obras y unidades: 1 obra por validar" })).toBeVisible();
  await page.getByRole("link", { name: "Edificio Las Acacias · ACA" }).first().click();
  await expect(page.getByText("La creó Rodrigo Pérez.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Aprobar obra" }).click();
  await expect(page.getByText(/aprobada: ya puede recibir requerimientos/)).toBeVisible();
  await expect(page.getByText("Obra pendiente de validación del Coordinador")).toHaveCount(0);
});

test("una obra rechazada muestra el motivo al Jefe PostVenta, que la corrige y la reenvía", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/obras");
  await page.getByRole("button", { name: "Nueva obra" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre de la obra").fill("Condominio Robles");
  await dialog.getByLabel("Código de obra").fill("RBX");
  await dialog.getByLabel("Zona").selectOption({ label: "Postventa Centro" });
  await dialog.getByLabel("Dirección").fill("Los Robles 50");
  await dialog.getByLabel("Comuna").fill("Maipú");
  await dialog.getByLabel("Ubicación").fill("-33.5, -70.75");
  await dialog.getByRole("button", { name: "Crear y enviar a validación" }).click();
  await expect(page.getByText(/enviada a validación/)).toBeVisible();

  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  await page.getByRole("link", { name: "Condominio Robles · RBX" }).first().click();
  await page.getByRole("button", { name: "Rechazar", exact: true }).click();
  await page.getByLabel("Motivo del rechazo").fill("La comuna es Cerrillos, no Maipú.");
  await page.getByRole("button", { name: "Rechazar obra" }).click();
  await expect(page.getByText("Obra rechazada por el Coordinador")).toBeVisible();

  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/obras");
  await page.getByRole("link", { name: "Condominio Robles · RBX" }).first().click();
  await expect(page.getByText("La comuna es Cerrillos, no Maipú.")).toBeVisible();
  await page.getByRole("button", { name: "Corregir y reenviar" }).click();
  await page.getByRole("dialog").getByLabel("Comuna").fill("Cerrillos");
  await page.getByRole("dialog").getByRole("button", { name: "Guardar y reenviar a validación" }).click();
  await expect(page.getByText(/enviada de nuevo a validación/)).toBeVisible();
  await expect(page.getByText("Obra pendiente de validación del Coordinador")).toBeVisible();
});
