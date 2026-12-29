import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { loginAs } from "./helpers";

test("una plantilla guardada en un Excel antiguo (#¿NOMBRE?) igual arma sus unidades y avisa", async ({ page, context }) => {
  const book = XLSX.read(readFileSync("public/plantillas/plantilla-obra-nueva-postventaxis.xlsx"));
  XLSX.utils.sheet_add_aoa(book.Sheets.Obra, [["Edificio Ficticio"], ["FIC"], ["Habitacional en Altura (Edificios)"], ["PostVenta Centro"], ["Calle Falsa 123"], ["Santiago"], ["-33.45, -70.66"]], { origin: "B2" });
  XLSX.utils.sheet_add_aoa(book.Sheets.Obra, [[2]], { origin: "B15" });
  XLSX.utils.sheet_add_aoa(book.Sheets.Obra, [[1], [2], [1]], { origin: "B22" });
  for (const ref of ["A2", "B2", "C2", "D2"]) book.Sheets.Unidades[ref] = { t: "e", v: 0x1d, w: "#NAME?" };
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;

  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  await page.getByRole("button", { name: "Cargar obra desde plantilla" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Cargar plantilla completada" })).toBeEnabled();
  await page.locator("#project-template-file").setInputFiles({ name: "obra.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });

  await expect(dialog.getByText(/Armamos las unidades con la configuración de la hoja «Obra»/)).toBeVisible();
  await dialog.getByText("Ver unidades").click();
  await expect(dialog.getByRole("list", { name: "Unidades por crear" }).getByRole("listitem")).toHaveText([/A 101/, /A 102/, /A 201/, /A 202/]);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await dialog.getByRole("button", { name: "Crear obra y 4 unidades" }).click();
  await expect(page.getByText(/Obra "Edificio Ficticio" creada con 4 unidades/)).toBeVisible();
});
