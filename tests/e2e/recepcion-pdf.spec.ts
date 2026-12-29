import { expect, test } from "@playwright/test";
import { loginAs, patchRecord } from "./helpers";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("al solicitar la recepción se adjuntan fotos y PDF, y el propietario ve el PDF", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-2");
  await patchRecord(page, "tickets", "t-2", { status: "EN_EJECUCION" });
  await page.reload();
  await page.getByRole("button", { name: "Solicitar recepción" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Trabajo realizado").fill("Se cambió el riel y se reguló la hoja.");
  const files = dialog.getByTestId("media-input");
  await files.setInputFiles([
    { name: "informe-trabajo.pdf", mimeType: "application/pdf", buffer: PDF },
    { name: "borrador.pdf", mimeType: "application/pdf", buffer: PDF },
    { name: "foto.png", mimeType: "image/png", buffer: PNG_1PX },
  ]);
  await expect(dialog.getByText("3 de 5 archivos")).toBeVisible();
  await dialog.getByRole("button", { name: "Quitar borrador.pdf" }).click();
  await expect(dialog.getByText("2 de 5 archivos")).toBeVisible();

  await files.setInputFiles({ name: "pesado.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(15 * 1024 * 1024 + 1) });
  await expect(dialog.getByText("pesado.pdf: El PDF pesa más de 15 MB.")).toBeVisible();

  await dialog.getByRole("button", { name: "Solicitar recepción" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByText("informe-trabajo.pdf")).toBeVisible();
  await expect(page.getByText(/Respaldo del trabajo realizado ·/)).toBeVisible();
  await expect(page.getByText("borrador.pdf")).toHaveCount(0);

  const owner = await page.evaluate(() => {
    const { state } = JSON.parse(localStorage.getItem("postventaxis:datos")!);
    const ticket = state.tickets.find((item: { id: string }) => item.id === "t-2");
    return state.units.find((item: { id: string }) => item.id === ticket.unitId).ownerId as string;
  });
  await loginAs(context, owner, "PROPIETARIO");
  await page.goto("/propietario/tickets/t-2");
  await expect(page.getByRole("heading", { name: "Documentos del trabajo" })).toBeVisible();
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Abrir" }).click();
  await popup;
});

test("asignar equipo muestra los equipos agrupados por especialidad", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-5");
  await patchRecord(page, "tickets", "t-5", { status: "VISITA_INSPECTIVA" });
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("postventaxis:datos")!);
    const crew = (id: string, name: string, specialty: string) => ({ id, name, specialty, type: "SUBCONTRATO", contactName: "Contacto", phone: "+56 9 0000 0000", zoneId: "z-centro", projectIds: [] });
    raw.state.crews.push(crew("x1", "Zeta Ficticia", "Pintura"), crew("x2", "Beta Ficticia", "Tabiquería"), crew("x3", "Alfa Ficticia", "Pintura"));
    localStorage.setItem("postventaxis:datos", JSON.stringify(raw));
  });
  await page.reload();
  await page.getByRole("button", { name: "Asignar equipo" }).click();
  const others = page.locator("dialog[open]").getByRole("region", { name: "Otros equipos de la zona" });
  await expect(others.getByRole("group", { name: "Pintura" })).toContainText(/Alfa Ficticia.*Zeta Ficticia/);
  await expect(others).toContainText(/Pintura.*Tabiquería/);
});
