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

test("el superadministrador no ve el resumen en su bandeja", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/requerimientos");
  await expect(page.getByRole("heading", { name: "Requerimientos", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Resumen" })).toHaveCount(0);
});
