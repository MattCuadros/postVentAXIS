import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test("el Jefe PostVenta cierra con el acta de conformidad firmada adjunta", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-2");
  await page.getByRole("button", { name: "Registrar acta de conformidad firmada" }).click();
  const dialog = page.locator("dialog[open]");

  // Sin acta no se puede cerrar.
  await dialog.getByRole("button", { name: "Registrar conformidad" }).click();
  await expect(dialog.getByText("Adjunta el acta firmada (PDF o foto).")).toBeVisible();

  // Un archivo que no es PDF ni imagen se rechaza.
  await dialog.getByLabel("Acta de conformidad firmada").setInputFiles({ name: "acta.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
  await dialog.getByRole("button", { name: "Registrar conformidad" }).click();
  await expect(dialog.getByText("El acta debe ser un PDF o una imagen.")).toBeVisible();

  await dialog.getByLabel("Acta de conformidad firmada").setInputFiles({ name: "acta-firmada.pdf", mimeType: "application/pdf", buffer: PDF });
  await dialog.getByRole("button", { name: "Registrar conformidad" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByText("Cerrado").first()).toBeVisible();
  await expect(page.getByText("acta-firmada.pdf").first()).toBeVisible();
  await expect(page.getByText(/Acta de conformidad firmada ·/)).toBeVisible();
});
