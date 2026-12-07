import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test.beforeEach(async ({ context }) => {
  await loginAs(context, "u-admin", "ADMIN");
});

test("el superadministrador ingresa un requerimiento a nombre de una unidad", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("link", { name: "Ingresar requerimiento" }).first().click();
  await expect(page).toHaveURL(/\/admin\/nuevo-requerimiento$/);
  await expect(page.getByText(/Ingresas este requerimiento a nombre de la unidad/)).toBeVisible();

  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Elige la vivienda donde está el problema.")).toBeVisible();
  await page.getByLabel("Obra").selectOption({ label: "Edificio Mirador Central" });
  await page.getByLabel("Unidad").selectOption({ label: "Torre A 704" });
  await expect(page.getByText(/^Titular: /)).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();

  await page.getByText("Sanitarias", { exact: true }).click();
  await page.getByLabel("Recinto").selectOption("Cocina");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("textbox", { name: "Descripción" }).fill("Aviso telefónico: gotea la llave del lavaplatos.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Torre A 704 · Edificio Mirador Central")).toBeVisible();
  await page.getByRole("button", { name: "Enviar requerimiento" }).click();

  await expect(page).toHaveURL(/\/admin\/requerimientos\/[^/]+$/);
  await expect(page.getByText("Aviso telefónico: gotea la llave del lavaplatos.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Iniciar revisión" })).toBeVisible();
});

test("el superadministrador registra la conformidad que el propietario dio fuera de la app", async ({ page }) => {
  await page.goto("/admin/requerimientos/t-2");
  await page.getByRole("button", { name: "Registrar conformidad del propietario" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Registrar conformidad" }).click();
  await expect(dialog.getByText("Cómo dio su conformidad: escribe al menos 10 caracteres.")).toBeVisible();
  await dialog.getByLabel("Cómo dio su conformidad").fill("Acta de recepción firmada en terreno.");
  await dialog.getByRole("button", { name: "Registrar conformidad" }).click();
  await expect(page.getByRole("button", { name: "Registrar conformidad del propietario" })).toHaveCount(0);
  await expect(page.getByText("Acta de recepción firmada en terreno.").first()).toBeVisible();
  await expect(page.getByText("Cerrado").first()).toBeVisible();
});

test("el superadministrador tiene el calendario, la carga de documentos y los indicadores de obra", async ({ page }) => {
  await page.goto("/admin/calendario");
  await expect(page.getByRole("heading", { name: "Calendario" })).toBeVisible();
  await expect(page.getByText(/trabajos programados de todas las zonas/)).toBeVisible();

  await page.goto("/admin/documentos");
  await expect(page.getByRole("heading", { name: "Cargar documento" })).toBeVisible();

  await page.goto("/admin/indicadores-obra");
  await expect(page.getByRole("heading", { name: "Indicadores de obra" })).toBeVisible();
  await expect(page.getByText(/para todas las obras/)).toBeVisible();
});

test("el encargado no ve la acción de registrar la conformidad", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-2");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Registrar conformidad del propietario" })).toHaveCount(0);
});
