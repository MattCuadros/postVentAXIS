import { expect, test } from "@playwright/test";
import { loginAs, savedState } from "./helpers";

test("el Coordinador elimina un requerimiento con su correlativo, sale del registro y lo puede restaurar", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/requerimientos/t-2");
  const folio = (await savedState(page)).state.tickets.find((item: { id: string }) => item.id === "t-2").folio as string;

  await page.getByRole("button", { name: "Eliminar requerimiento" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Correlativo del requerimiento").fill("XXX-0001-C");
  await dialog.getByRole("button", { name: "Continuar" }).click();
  await expect(dialog.getByText(`Escribe el correlativo tal como aparece: ${folio}.`)).toBeVisible();
  await expect(dialog.getByText("Escribe el motivo (al menos 5 caracteres).")).toBeVisible();

  await dialog.getByLabel("Correlativo del requerimiento").fill(folio.toLowerCase());
  await dialog.getByLabel("Motivo").fill("Unidad equivocada");
  await dialog.getByRole("button", { name: "Continuar" }).click();
  await dialog.getByRole("button", { name: "Sí, eliminar" }).click();

  await expect(page).toHaveURL(/\/admin\/mal-ingresados/);
  await expect(page.getByRole("heading", { name: folio })).toBeVisible();
  await expect(page.getByText("Unidad equivocada")).toBeVisible();

  // Ya no está en la bandeja ni se abre por su enlace.
  await page.goto("/admin/requerimientos?estado=TODOS");
  await expect(page.locator("table tbody tr").first()).toBeVisible();
  await expect(page.locator("table").getByText(folio)).toHaveCount(0);
  await page.goto("/admin/requerimientos/t-2");
  await expect(page.getByText("No encontramos este requerimiento")).toBeVisible();

  await page.goto("/admin/mal-ingresados");
  await page.getByRole("button", { name: `Restaurar ${folio}` }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Sí, restaurar" }).click();
  await expect(page.getByText("No hay requerimientos mal ingresados")).toBeVisible();

  // También se puede eliminar desde esta lista, solo con el correlativo.
  await page.getByRole("button", { name: "Eliminar un requerimiento" }).click();
  await dialog.getByLabel("Correlativo del requerimiento").fill(folio);
  await dialog.getByLabel("Motivo").fill("Duplicado");
  await dialog.getByRole("button", { name: "Continuar" }).click();
  await dialog.getByRole("button", { name: "Sí, eliminar" }).click();
  await expect(page.getByRole("heading", { name: folio })).toBeVisible();
});

test("el Jefe PostVenta no puede eliminar requerimientos", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-2");
  await expect(page.getByRole("heading", { name: "Historial" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Eliminar requerimiento" })).toHaveCount(0);
  await page.goto("/admin/mal-ingresados");
  await expect(page).not.toHaveURL(/mal-ingresados/);
});
