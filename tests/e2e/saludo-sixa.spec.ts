import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test.beforeEach(async ({ context }) => {
  // El saludo no se abre en navegadores automatizados: aquí se simula uno normal.
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
});

test("Sixa saluda al ingresar, una vez al día, y de nuevo tras salir de la sesión", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin");
  const greeting = page.getByRole("dialog").filter({ hasText: "El saludo de Sixa" });
  await expect(greeting).toBeVisible();
  await expect(greeting.getByRole("img", { name: /Construimos cambios que trascienden/ })).toBeVisible();
  await greeting.getByRole("button", { name: "¡Gracias, Sixa!" }).click();
  await expect(greeting).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("button", { name: "Ayuda" })).toBeVisible();
  await expect(greeting).toHaveCount(0);

  await page.getByRole("button", { name: /^Menú de|Menú de/ }).click();
  await page.getByRole("menuitem", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/login/);
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin");
  await expect(greeting).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(greeting).toHaveCount(0);
});

test("Sixa lleva la decoración de la campaña de la fecha", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  const scene = page.locator("dialog [data-campana]");
  await page.clock.setFixedTime(new Date("2026-12-24T15:00:00Z"));
  await page.goto("/admin");
  await expect(scene).toHaveAttribute("data-campana", "NAVIDAD");
  // Otro día, otra campaña; del 1 al 21 de noviembre no hay ninguna.
  await page.clock.setFixedTime(new Date("2027-09-18T15:00:00Z"));
  await page.reload();
  await expect(scene).toHaveAttribute("data-campana", "FIESTAS_PATRIAS");
  await page.clock.setFixedTime(new Date("2027-11-10T15:00:00Z"));
  await page.reload();
  await expect(page.getByRole("button", { name: "¡Gracias, Sixa!" })).toBeVisible();
  await expect(scene).toHaveCount(0);
});

test("el propietario no ve el saludo", async ({ page, context }) => {
  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario");
  await expect(page.getByRole("region", { name: "Bienvenida" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
