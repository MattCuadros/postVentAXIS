import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("el Jefe PostVenta y el Coordinador tienen la sección Capacitación", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado");
  await page.getByRole("link", { name: "Capacitación" }).first().click();
  await expect(page).toHaveURL(/\/encargado\/capacitacion$/);
  await expect(page.getByRole("heading", { name: "Capacitación" })).toBeVisible();
  // Las sesiones de ejemplo no tienen videos: los videos viven en Supabase.
  await expect(page.getByText(/Las cápsulas se ven al ingresar con tu cuenta de Google/)).toBeVisible();
});

test("el propietario no tiene la sección Capacitación", async ({ page, context }) => {
  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario");
  await expect(page.getByRole("link", { name: "Capacitación" })).toHaveCount(0);
});

test("el Coordinador entra a Capacitación desde su menú", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/capacitacion");
  await expect(page.getByRole("heading", { name: "Capacitación" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Capacitación" }).first()).toHaveAttribute("href", "/admin/capacitacion");
});
