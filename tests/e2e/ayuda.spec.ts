import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("Ayuda: descarga el manual del perfil y envía una propuesta de mejora", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado");
  await page.getByRole("button", { name: "Ayuda" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: /Descargar manual del Jefe PostVenta/ }).click()]);
  expect(download.suggestedFilename()).toBe("PostventAXIS - Manual del Jefe PostVenta.pdf");
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");

  let sent: Record<string, unknown> | null = null;
  await page.route("**/api/feedback", async (route) => { sent = route.request().postDataJSON(); await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }); });
  await page.getByRole("button", { name: "Ayuda" }).click();
  await page.getByRole("menuitem", { name: /Proponer mejora o reportar error/ }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "Enviar" }).click();
  await expect(dialog.getByText(/mínimo 10 caracteres/)).toBeVisible();
  await dialog.getByText("Reporte de error").click();
  await dialog.getByLabel(/Qué pasó/).fill("La bandeja no muestra el folio en el teléfono.");
  await dialog.getByRole("button", { name: "Enviar" }).click();
  await expect(dialog.getByText(/Tu mensaje llegó/)).toBeVisible();
  expect(sent).toMatchObject({ kind: "ERROR", message: "La bandeja no muestra el folio en el teléfono.", page: "/encargado", screenshot: null });
});

test("el propietario ve su propio manual", async ({ page, context }) => {
  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario");
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByRole("menuitem", { name: /Descargar manual de usuario/ })).toHaveAttribute("href", "/manuales/manual-propietario.pdf");
});
