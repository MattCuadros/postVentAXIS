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
  await expect(page.getByText(/Las cápsulas se ven al ingresar con tu propia cuenta/)).toBeVisible();
});

test("el Coordinador también tiene el Onboarding en Ayuda", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin");
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByRole("menuitem", { name: /Onboarding/ })).toHaveAttribute("href", "/admin/onboarding");
  await page.goto("/admin/onboarding");
  await expect(page.getByRole("heading", { name: "Onboarding" })).toBeVisible();
});

test("el propietario tiene su Onboarding en Ayuda, junto al recorrido guiado", async ({ page, context }) => {
  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario");
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByRole("menuitem", { name: /Recorrido guiado/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Onboarding/ })).toHaveAttribute("href", "/propietario/onboarding");
  await page.goto("/propietario/onboarding");
  await expect(page.getByRole("heading", { name: "Onboarding" })).toBeVisible();
});

test("el Gerente y el Supervisor también tienen su Onboarding", async ({ page, context }) => {
  await loginAs(context, "u-gerente", "GERENTE");
  await page.goto("/gerencia/onboarding");
  await expect(page.getByRole("heading", { name: "Onboarding" })).toBeVisible();
  await loginAs(context, "u-sup-centro", "SUPERVISOR");
  await page.goto("/supervisor");
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByRole("menuitem", { name: /Onboarding/ })).toHaveAttribute("href", "/supervisor/onboarding");
});

test("el Administrador de obra tiene su Onboarding en Ayuda", async ({ page, context }) => {
  await loginAs(context, "u-admin-obra", "ADMIN_OBRA");
  await page.goto("/admin-obra");
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByRole("menuitem", { name: /Onboarding/ })).toHaveAttribute("href", "/admin-obra/onboarding");
  await page.goto("/admin-obra/onboarding");
  await expect(page.getByRole("heading", { name: "Onboarding" })).toBeVisible();
});

test("la lista de Usuarios del Coordinador tiene la columna de avance del Onboarding", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/usuarios");
  await expect(page.getByRole("columnheader", { name: /Onboarding/ })).toBeVisible();
  // Con usuarios de ejemplo no hay avance real: la celda muestra un guion, no un 0 %.
  await expect(page.getByTitle("Sin datos de Onboarding").first()).toBeVisible();
});
