import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("el superadministrador aplica las fechas de recepción a todas las unidades de la obra", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras/p-mirador");
  await page.getByRole("button", { name: "Fechas de la obra" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Fecha Recepción Provisoria").fill("");
  await dialog.getByLabel("Fecha Recepción Final Municipal").fill("");
  await dialog.getByRole("button", { name: "Aplicar a todas las unidades" }).click();
  await expect(dialog.getByText("Indica al menos una de las dos fechas.")).toBeVisible();

  await dialog.getByLabel("Fecha Recepción Provisoria").fill("2026-05-29");
  await dialog.getByLabel("Fecha Recepción Final Municipal").fill("2026-06-30");
  await dialog.getByRole("button", { name: "Aplicar a todas las unidades" }).click();
  await expect(page.getByText(/Fechas de recepción aplicadas a 3 unidades de Edificio Mirador Central\./)).toBeVisible();
  await expect(page.getByRole("cell", { name: "29 de mayo" })).toHaveCount(3);
  await expect(page.getByRole("cell", { name: "30 de junio" })).toHaveCount(3);
});
