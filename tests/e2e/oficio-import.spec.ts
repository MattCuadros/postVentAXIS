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

test("un oficio con informe técnico se registra como un requerimiento por cada petición", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/documentos");
  await page.locator("#document-file").setInputFiles({
    name: "oficio.pdf",
    mimeType: "application/pdf",
    buffer: textPdf([
      "INSTITUCION DEMO",
      "ORD. N* 12",
      "ANT.: Edificio Mirador Central",
      "MAT.: Problemas Post venta",
      "SANTIAGO, 20.OCT.026.",
      "INFORME TECNICO N*730",
      "Foto N*1 Filtraciones en ventanas del segundo piso a consecuencia de la lluvia",
      "Foto N*2 Filtraciones en ventanas del segundo piso a consecuencia de la lluvia",
      "Foto N*3 Manchas planchas de cielo en oficina de Asesoria tecnica.",
      "Foto N*4 Llave de lavamanos de calabozo 2 de adulto con desperfecto.",
    ]),
  });
  await expect(page.getByLabel("Tipo de documento")).toHaveValue("OFICIO");
  for (const index of [1, 2, 3]) {
    const card = page.getByRole("region", { name: `Requerimiento ${index}` });
    await expect(card).toBeVisible();
    // La obra se reconoce desde "ANT.:"; la unidad se elige.
    await expect(card.getByLabel("Obra")).toHaveValue("p-mirador");
    await card.getByLabel("Unidad", { exact: true }).selectOption("un-1");
  }
  await expect(page.getByRole("region", { name: "Requerimiento 4" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Requerimiento 1" }).getByLabel("Descripción")).toHaveValue(
    "Filtraciones en ventanas del segundo piso a consecuencia de la lluvia (informe técnico N° 730, fotos 1 y 2).",
  );
  await expect(page.getByRole("region", { name: "Requerimiento 2" }).getByLabel("Recinto")).toHaveValue("Oficina de asesoria tecnica");

  await page.getByRole("button", { name: "Registrar 3 requerimientos" }).click();
  await expect(page.getByText("3 requerimientos registrados desde el documento.")).toBeVisible();
});
