import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("el Jefe PostVenta abre su Onboarding desde el menú Ayuda", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado");
  // Ya no es una sección del menú lateral: vive en Ayuda.
  await expect(page.getByRole("link", { name: "Capacitación" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ayuda" }).click();
  await page.getByRole("menuitem", { name: /Onboarding/ }).click();
  await expect(page).toHaveURL(/\/encargado\/onboarding$/);
  await expect(page.getByRole("heading", { name: "Onboarding" })).toBeVisible();
  // Las sesiones de ejemplo no tienen videos: los videos viven en Supabase.
  await expect(page.getByText(/Las cápsulas se ven al ingresar con tu cuenta de Google/)).toBeVisible();
});

test("el Coordinador también tiene el Onboarding en Ayuda", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin");
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByRole("menuitem", { name: /Onboarding/ })).toHaveAttribute("href", "/admin/onboarding");
  await page.goto("/admin/onboarding");
  await expect(page.getByRole("heading", { name: "Onboarding" })).toBeVisible();
});

test("el propietario no tiene Onboarding en Ayuda", async ({ page, context }) => {
  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario");
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByRole("menuitem", { name: /Recorrido guiado/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Onboarding/ })).toHaveCount(0);
});
