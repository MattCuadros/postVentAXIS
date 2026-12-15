import { inflateSync } from "node:zlib";
import { expect, test, type Download } from "@playwright/test";
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { loginAs } from "./helpers";

async function bytesOf(download: Download) {
  return Buffer.concat(await (await download.createReadStream()).toArray());
}

/** Texto de las hojas: pdf-lib escribe cada línea como cadena hexadecimal en un flujo comprimido. */
function pageText(bytes: Buffer): string {
  const raw = bytes.toString("latin1");
  let text = "";
  for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try { text += inflateSync(Buffer.from(match[1], "latin1")).toString("latin1"); } catch { /* flujo sin comprimir */ }
  }
  return [...text.matchAll(/<([0-9A-Fa-f]+)> Tj/g)].map((item) => Buffer.from(item[1], "hex").toString("latin1")).join("\n");
}

test("tarjeta PDF del requerimiento: con enlace a la ubicación y datos del propietario solo si se marcan", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-1");
  const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Tarjeta del requerimiento" }) });
  await expect(panel).toBeVisible();

  const [first] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Descargar PDF" }).click()]);
  expect(first.suggestedFilename()).toMatch(/^requerimiento-.+\.pdf$/);
  const plain = await bytesOf(first);
  const pdf = await PDFDocument.load(plain);
  expect(pdf.getPageCount()).toBe(1);
  const annots = pdf.getPage(0).node.lookupMaybe(PDFName.of("Annots"), PDFArray);
  const uri = annots ? String((annots.lookup(0, PDFDict).lookup(PDFName.of("A"), PDFDict)).get(PDFName.of("URI"))) : "";
  expect(uri).toContain("google.com/maps");
  const text = pageText(plain);
  expect(text).toContain("Av. Ejemplo 1234, Santiago");
  expect(text).not.toContain("Contacto");

  await panel.getByLabel(/Incluir datos del/).check();
  const [second] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Descargar PDF" }).click()]);
  expect(pageText(await bytesOf(second))).toContain("Contacto");
});
