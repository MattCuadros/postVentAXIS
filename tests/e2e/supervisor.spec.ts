import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

/** PDF mínimo con texto digital (ASCII), suficiente para que pdfjs lo lea sin recurrir a OCR. */
function textPdf(lines: string[]): Buffer {
  const escape = (line: string) => line.replace(/[\\()]/g, "\\$&");
  const content = `BT /F1 12 Tf 50 750 Td 16 TL ${lines.map((line) => `(${escape(line)}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

test("el Supervisor ve solo su sección y las obras de su zona", async ({ page, context }) => {
  await loginAs(context, "u-sup-centro", "SUPERVISOR");
  await page.goto("/supervisor");
  const nav = page.getByRole("navigation", { name: "Navegación del supervisor" });
  for (const label of ["Requerimientos", "Ingresar requerimiento", "Calendario", "Cargar documento", "Equipos de trabajo"]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  for (const label of ["Estadísticas", "Cierre de obra", "Solicitudes", "Obras y unidades", "Usuarios"]) {
    await expect(nav.getByRole("link", { name: label })).toHaveCount(0);
  }
  await expect(page.getByText("Supervisor · Postventa Centro")).toBeVisible();

  // Las secciones del Jefe PostVenta lo devuelven a la suya.
  await page.goto("/encargado/estadisticas");
  await expect(page).toHaveURL(/\/supervisor$/);
  await page.goto("/supervisor/calendario");
  await expect(page).toHaveURL(/\/supervisor\/calendario$/);
});

test("el Supervisor ingresa un requerimiento a mano en una obra de su zona", async ({ page, context }) => {
  await loginAs(context, "u-sup-centro", "SUPERVISOR");
  await page.goto("/supervisor/nuevo-requerimiento");
  await page.getByRole("button", { name: "Continuar" }).click();
  // Solo obras de Postventa Centro.
  await expect(page.getByLabel("Obra").locator("option", { hasText: "Condominio Los Robles" })).toHaveCount(0);
  await page.getByLabel("Obra").selectOption({ label: "Edificio Mirador Central" });
  await page.getByLabel("Unidad").selectOption({ label: "Torre A 704" });
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByText("Sanitarias", { exact: true }).click();
  await page.getByLabel("Recinto").selectOption("Cocina");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("textbox", { name: "Descripción" }).fill("Aviso del supervisor: gotea la llave de la cocina.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Enviar requerimiento" }).click();

  await expect(page).toHaveURL(/\/supervisor\/tickets\/[^/]+$/);
  await page.getByRole("button", { name: "Iniciar revisión" }).click();
  await expect(page.getByRole("button", { name: "Registrar visita" })).toBeVisible();
});

test("al cargar un documento, el Supervisor solo elige unidades existentes", async ({ page, context }) => {
  await loginAs(context, "u-sup-centro", "SUPERVISOR");
  await page.goto("/supervisor/documentos");
  await page.locator("#document-file").setInputFiles({
    name: "correo.pdf",
    mimeType: "application/pdf",
    buffer: textPdf([
      "De: Pedro Nuevo <pnuevo@correo.cl>",
      "Asunto: Filtracion en bano de la unidad",
      "Hay una filtracion bajo el lavamanos del bano principal desde hace una semana.",
    ]),
  });
  await expect(page.getByRole("heading", { name: "Requerimiento 1" })).toBeVisible();
  await page.getByLabel("Obra").selectOption("p-mirador");
  const unit = page.getByLabel("Unidad", { exact: true });
  await expect(unit.locator("option", { hasText: "Crear unidad nueva" })).toHaveCount(0);
  await unit.selectOption("un-1");
  await page.getByLabel("Recinto").fill("Baño principal");
  await page.getByLabel("Origen de la falla").selectOption("c-sanitarias");
  await page.getByLabel("Descripción").fill("Filtración bajo el lavamanos del baño principal.");
  await page.getByRole("button", { name: "Registrar 1 requerimiento" }).click();
  await expect(page.getByText("1 requerimiento registrado desde el documento.")).toBeVisible();
});

test("el Jefe PostVenta también ingresa un requerimiento a mano en su zona", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado");
  await page.getByRole("link", { name: "Ingresar requerimiento" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("Obra").locator("option", { hasText: "Condominio Los Robles" })).toHaveCount(0);
  await page.getByLabel("Obra").selectOption({ label: "Edificio Mirador Central" });
  await page.getByLabel("Unidad").selectOption({ label: "Torre A 704" });
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByText("Sanitarias", { exact: true }).click();
  await page.getByLabel("Recinto").selectOption("Cocina");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("textbox", { name: "Descripción" }).fill("Aviso telefónico al Jefe PostVenta: gotea la llave.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Enviar requerimiento" }).click();
  await expect(page).toHaveURL(/\/encargado\/tickets\/[^/]+$/);
});
