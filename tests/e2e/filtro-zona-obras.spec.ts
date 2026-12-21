import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("el Coordinador filtra las obras por zona con casillas", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  const zona = page.getByRole("group", { name: "Zona" });
  await expect(page.getByRole("link", { name: /Alto Bulnes III/ })).toBeVisible();

  await zona.getByLabel("Postventa Sur").check();
  await expect(page.getByRole("link", { name: /Condominio Los Robles/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Alto Bulnes III/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Edificio Mirador Central/ })).toHaveCount(0);

  await zona.getByLabel("Postventa Austral").check();
  await expect(page.getByRole("link", { name: /Alto Bulnes III/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Condominio Los Robles/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Edificio Mirador Central/ })).toHaveCount(0);

  await zona.getByLabel("Postventa Sur").uncheck();
  await zona.getByLabel("Postventa Austral").uncheck();
  await expect(page.getByRole("link", { name: /Edificio Mirador Central/ })).toBeVisible();
});

test("la tarjeta de la obra separa unidades de espacios comunes", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: /Edificio Mirador Central/ }) });
  await expect(card.getByText("espacio común", { exact: true })).toBeVisible();
  await expect(card.getByText(/^unidades?$/)).toBeVisible();
});
