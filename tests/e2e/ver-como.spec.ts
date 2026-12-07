import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test.beforeEach(async ({ context }) => {
  await loginAs(context, "u-admin", "ADMIN");
});

test("el superadministrador navega como encargado zonal y vuelve", async ({ page }) => {
  await page.goto("/admin");
  await page.getByLabel("Ver como", { exact: true }).selectOption("ENCARGADO");
  await expect(page).toHaveURL(/\/encargado$/);
  await expect(page.getByRole("status").filter({ hasText: "Estás viendo PostventAXIS como Encargado zonal de todas las zonas" })).toBeVisible();
  // Menú del encargado, no el del superadministrador.
  const nav = page.getByRole("navigation", { name: "Navegación del encargado" });
  await expect(nav.getByRole("link", { name: "Solicitudes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Usuarios" })).toHaveCount(0);
  // Ve requerimientos de todas las zonas (Centro y Sur).
  await expect(page.getByText("MIR-0001-C").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/^[A-Z]{2,4}-\d{4}-S$/).filter({ visible: true }).first()).toBeVisible();
  // El encabezado sigue mostrando a quien ingresó.
  await expect(page.getByRole("banner").getByText("Carolina Fuentes").first()).toBeVisible();
  await page.getByRole("link", { name: "Volver a superadministrador" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByLabel("Ver como", { exact: true })).toHaveValue("ADMIN");
});

test("como encargado, una acción queda registrada a nombre del superadministrador", async ({ page }) => {
  await page.goto("/encargado/tickets/t-1");
  await expect(page.getByLabel("Ver como", { exact: true })).toHaveValue("ENCARGADO");
  await page.getByRole("button", { name: "Iniciar trabajo" }).click();
  // El historial del requerimiento muestra a la superadministradora como quien actuó.
  await expect(page.getByRole("main").getByText(/Carolina Fuentes/).first()).toBeVisible();
});

test("como administrador de obra ve los indicadores de todas las obras, solo lectura", async ({ page }) => {
  await page.goto("/admin");
  await page.getByLabel("Ver como", { exact: true }).selectOption("ADMIN_OBRA");
  await expect(page).toHaveURL(/\/admin-obra$/);
  await expect(page.getByRole("heading", { name: "Indicadores de obra" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Administrador de obra de todas las obras" })).toBeVisible();
});

test("como propietario, elige la unidad y ve sus requerimientos", async ({ page }) => {
  await page.goto("/admin");
  await page.getByLabel("Ver como", { exact: true }).selectOption("PROPIETARIO");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Obra").selectOption({ label: "Edificio Mirador Central" });
  await dialog.getByLabel("Unidad").selectOption({ label: "Torre A 704" });
  await expect(dialog.getByText("Titular: Andrés Muñoz")).toBeVisible();
  await dialog.getByRole("button", { name: "Ver como propietario" }).click();
  await expect(page).toHaveURL(/\/propietario$/);
  await expect(page.getByRole("status").filter({ hasText: "Propietario de Torre A 704 · Edificio Mirador Central (Andrés Muñoz)" })).toBeVisible();
  await expect(page.getByText("MIR-0002-C").filter({ visible: true }).first()).toBeVisible();
});
