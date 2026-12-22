import { expect, test } from "@playwright/test";
import { loginAs, patchRecord, savedState } from "./helpers";

test("obra Retail solo ofrece unidades Local y permite agregar Local 3", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  await page.getByRole("button", { name: "Nueva obra" }).click();
  const projectDialog = page.locator("dialog[open]");
  await projectDialog.getByLabel("Nombre de la obra").fill("Retail de prueba");
  await projectDialog.getByLabel("Código de obra").fill("RTP");
  await projectDialog.getByLabel("Tipo de obra").selectOption("RETAIL");
  await projectDialog.getByLabel("Zona").selectOption({ index: 1 });
  await projectDialog.getByLabel("Dirección").fill("Av. Comercio 1");
  await projectDialog.getByLabel("Comuna").fill("Santiago");
  await projectDialog.getByLabel("Ubicación").fill("-33.44, -70.66");
  await projectDialog.getByRole("button", { name: "Crear obra" }).click();
  await page.getByRole("link", { name: /Retail de prueba/ }).click();
  await page.getByRole("button", { name: "Agregar unidad" }).click();

  const unitDialog = page.locator("dialog[open]");
  // Retail: Local (por defecto), Bodega o Espacio común; nunca Casa.
  await expect(unitDialog.getByLabel("Tipo")).toHaveValue("LOCAL");
  await expect(unitDialog.locator("select[name=unit-type] option")).toHaveText(["Local", "Bodega", "Espacio común"]);
  await expect(unitDialog.getByLabel("Administrador", { exact: true })).toBeVisible();
  await unitDialog.getByLabel("Número").fill("3");
  await unitDialog.getByLabel("Fecha Recepción Provisoria").fill("2026-08-10");
  await unitDialog.getByLabel("Fecha Recepción Final Municipal").fill("2026-09-01");
  await unitDialog.getByRole("button", { name: "Agregar unidad" }).click();
  await expect(page.getByRole("cell", { name: "Local 3" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Fecha Recepción Provisoria" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Fecha Recepción Final Municipal" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Fecha entrega a administrador" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Pendiente" }).first()).toBeVisible();

  // Bodega con código y en subterráneo.
  await page.getByRole("button", { name: "Agregar unidad" }).click();
  await unitDialog.getByLabel("Tipo").selectOption("BODEGA");
  await unitDialog.getByLabel("Piso").fill("-1");
  await unitDialog.getByLabel("Número").fill("B-001");
  await unitDialog.getByRole("button", { name: "Agregar unidad" }).click();
  await expect(page.getByRole("cell", { name: "Bodega B-001 (piso -1)" })).toBeVisible();
  const state = (await savedState(page)).state;
  const localId = state.units.find((unit: { projectId: string; number: string }) => unit.projectId === state.projects.find((project: { code: string }) => project.code === "RTP").id && unit.number === "3").id;
  await patchRecord(page, "tickets", "t-3", { unitId: localId });
  await page.reload();
  await page.goto("/admin/requerimientos/t-3");
  await expect(page.getByRole("heading", { name: "Administrador", exact: true })).toBeVisible();
});

test("el código de obra admite números para una segunda etapa (MIR2)", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  await page.getByRole("button", { name: "Nueva obra" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Nombre de la obra").fill("Edificio Mirador Central etapa 2");
  await dialog.getByLabel("Código de obra").fill("2MI");
  await dialog.getByLabel("Tipo de obra").selectOption("HABITACIONAL_ALTURA");
  await dialog.getByLabel("Zona").selectOption({ index: 1 });
  await dialog.getByLabel("Dirección").fill("Av. Ejemplo 1236");
  await dialog.getByLabel("Comuna").fill("Santiago");
  await dialog.getByLabel("Ubicación").fill("-33.44, -70.66");
  await dialog.getByRole("button", { name: "Crear obra" }).click();
  await expect(dialog.getByText(/empezando con letra/)).toBeVisible();
  await dialog.getByLabel("Código de obra").fill("mir2");
  await dialog.getByRole("button", { name: "Crear obra" }).click();
  await expect(page.getByRole("link", { name: /Edificio Mirador Central etapa 2 · MIR2/ })).toBeVisible();
});
