import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("el Jefe PostVenta ve el resumen y la agenda de hoy sobre la tabla de requerimientos", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  // Los datos semilla son de ejemplo: se suman para que el resumen tenga contenido.
  await page.addInitScript(() => localStorage.setItem("postventaxis:incluir-ejemplos", "1"));
  await page.goto("/encargado");

  const summary = page.getByRole("region", { name: "Resumen" });
  await expect(summary.getByRole("heading", { name: "Últimos ingresados" })).toBeVisible();
  await expect(summary.getByRole("heading", { name: "Cómo vamos" })).toBeVisible();
  await expect(summary.getByText("Más antiguo sin cerrar")).toBeVisible();
  await expect(summary.getByRole("heading", { name: "Hoy", exact: true })).toBeVisible();
  // Los últimos ingresados enlazan al detalle del requerimiento.
  await expect(summary.locator('a[href^="/encargado/tickets/"]').first()).toBeVisible();
  await summary.getByRole("link", { name: "Abrir calendario" }).click();
  await expect(page).toHaveURL(/\/encargado\/calendario$/);
});

test("el Coordinador no ve el resumen en su bandeja", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/requerimientos");
  await expect(page.getByRole("heading", { name: "Requerimientos", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Resumen" })).toHaveCount(0);
});

test("el resumen respeta la zona elegida en el filtro", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.addInitScript(() => localStorage.setItem("postventaxis:incluir-ejemplos", "1"));
  await page.goto("/admin");
  await page.getByLabel("Ver como", { exact: true }).selectOption("ENCARGADO");
  await expect(page).toHaveURL(/\/encargado$/);

  const summary = page.getByRole("region", { name: "Resumen" });
  // Sin filtro, como Jefe de todas las zonas, ve ingresos de Centro.
  await expect(summary.getByText(/-C$/).first()).toBeVisible();

  await page.getByLabel("Zona").selectOption({ label: "Postventa Sur" });
  await expect(page.getByText(/abiertos? en Postventa Sur/)).toBeVisible();
  await expect(summary.getByText(/^[A-Z0-9]{2,4}-\d{4}-S$/).first()).toBeVisible();
  // Ningún folio de otra zona en los paneles del resumen.
  await expect(summary.getByText(/^[A-Z0-9]{2,4}-\d{4}-[CA]$/)).toHaveCount(0);
});

test("el Jefe PostVenta de una zona solo ve ingresos de su zona en el resumen", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.addInitScript(() => localStorage.setItem("postventaxis:incluir-ejemplos", "1"));
  await page.goto("/encargado");

  const summary = page.getByRole("region", { name: "Resumen" });
  await expect(summary.getByText(/^[A-Z0-9]{2,4}-\d{4}-C$/).first()).toBeVisible();
  await expect(summary.getByText(/^[A-Z0-9]{2,4}-\d{4}-[SA]$/)).toHaveCount(0);
});
