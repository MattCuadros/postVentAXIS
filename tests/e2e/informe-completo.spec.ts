import { expect, test } from "@playwright/test";
import { PDFDocument, PDFDict, PDFName } from "pdf-lib";
import { loginAs, patchRecord, savedState } from "./helpers";

// PNG 320x240, solo para comprobar que la foto del problema entra al informe.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAAFeUlEQVR4nO3TxaEQBhQAwV/OKwLX4BLc3QkOLb6yOFDFkulg9rAHe2j28OyR2aOzx2aPz56YPTl7avb07JnZs7P/zJ6bPT97Yfbi7KXZy7NXZq/OXpu9Pvvv7I3Zm7O3Zm/P3pm9O3tv9v7sg9mHs49mH88+mX06+2z2+eyL2Zezr2Zfz76ZfTv7bvb97IfZj7P/zX6a/Tz7Zfbr7LfZ77M/Zn/O/hpmZuY/5oP/WzAz899kNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpsNzMwcNhuYmTlsNjAzc9hsYGbmsNnAzMxhs4GZmcNmAzMzh80GZmYOmw3MzBw2G5iZOWw2MDNz2GxgZuaw2cDMzGGzgZmZw2YDMzOHzQZmZg6bDczMHDYbmJk5bDYwM3PYbGBm5rDZwMzMYbOBmZnDZgMzM4fNBmZmDpt/AwXwwYFDhTE/AAAAAElFTkSuQmCC";

test("informe completo: resumen más una ficha por requerimiento abierto, con su foto", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/estadisticas");
  const state = (await savedState(page)).state;
  const ticket = state.tickets.find((item: { status: string; unitId: string }) => !["CERRADO", "NO_PROCEDE"].includes(item.status) && state.units.find((unit: { id: string; projectId: string }) => unit.id === item.unitId && state.projects.find((project: { id: string; zoneId: string }) => project.id === unit.projectId)?.zoneId === "z-centro"));
  await patchRecord(page, "tickets", ticket.id, { media: [{ id: "m-informe", url: PNG, type: "IMAGE", durationSeconds: null, stage: "PROBLEMA", uploadedById: "u-enc-centro", createdAt: ticket.createdAt }] });
  await page.reload();

  await page.getByLabel("Incluir datos de ejemplo").check();
  await page.getByRole("button", { name: "Todo el período" }).click();
  await page.getByLabel("Estado").selectOption("ABIERTOS");
  await page.getByLabel(/^Completo/).check();
  await expect(page.getByText("Sin datos personales del titular.")).toBeVisible();
  await expect(page.getByLabel(/Incluir contacto del/)).not.toBeChecked();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar PDF" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^informe-completo-.*\.pdf$/);
  const bytes = Buffer.concat(await (await download.createReadStream()).toArray());
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBeGreaterThan(1);
  const images = pdf.getPages().slice(1).flatMap((pdfPage) => {
    const xObjects = pdfPage.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    return xObjects ? xObjects.keys() : [];
  });
  expect(images.length).toBeGreaterThan(0);

  // Resumido sigue siendo una sola hoja.
  await page.getByLabel("Resumido").check();
  const [summary] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar PDF" }).click()]);
  const summaryPdf = await PDFDocument.load(Buffer.concat(await (await summary.createReadStream()).toArray()));
  expect(summaryPdf.getPageCount()).toBe(1);
});
