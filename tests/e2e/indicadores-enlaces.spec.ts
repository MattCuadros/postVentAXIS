import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("los gráficos de Indicadores llevan a Requerimientos filtrado", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin");
  await page.getByLabel("Período").selectOption("TODO");
  await page.getByLabel("Incluir datos de ejemplo").check();

  const failures = page.getByRole("region").filter({ has: page.getByRole("heading", { name: "Fallas más frecuentes" }) });
  const first = failures.getByRole("link").first();
  const label = (await first.getAttribute("aria-label")) ?? "";
  const [, count, origin] = label.match(/^Ver los (\d+) requerimientos de (.+)$/) ?? [];
  await first.click();
  await expect(page).toHaveURL(/\/admin\/requerimientos\?estado=TODOS&origen=/);
  await expect(page.getByLabel("Origen")).toHaveValue(/.+/);
  await expect(page.getByLabel("Estado")).toHaveValue("TODOS");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(Number(count));
  for (const cell of await rows.locator("td:nth-child(3)").allInnerTexts()) expect(cell).toBe(origin);

  await page.getByRole("button", { name: "Quitar filtros" }).click();
  await expect(page.getByLabel("Origen")).toHaveValue("");
});

test("la tabla de zonas enlaza al detalle de la zona", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin");
  await page.getByLabel("Período").selectOption("TODO");
  await page.getByLabel("Incluir datos de ejemplo").check();
  const zones = page.getByRole("region").filter({ has: page.getByRole("heading", { name: "Requerimientos por zona" }) });
  await zones.getByText("Ver como tabla").click();
  await zones.getByRole("link", { name: "Postventa Sur" }).click();
  await expect(page).toHaveURL(/zona=z-sur/);
  await expect(page.getByLabel("Zona")).toHaveValue("z-sur");
  await expect(page.locator("tbody tr").first()).toContainText("-S");
});
