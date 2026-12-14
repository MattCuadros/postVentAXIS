import { expect, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { loginAs } from "./helpers";

test("el Gerente ve estadísticas, indicadores y requerimientos de todas las zonas, sin poder cambiar nada", async ({ page, context }) => {
  await loginAs(context, "u-gerente", "GERENTE");
  await page.goto("/");
  await expect(page).toHaveURL(/\/gerencia$/);
  await expect(page.getByRole("heading", { name: "Estadísticas" })).toBeVisible();
  await expect(page.getByText(/^Todas las zonas · /)).toBeVisible();
  await expect(page.getByText("Gerente · todas las zonas (solo lectura)")).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Navegación de gerencia" });
  for (const label of ["Estadísticas por zona", "Indicadores", "Indicadores de obra", "Requerimientos"]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Usuarios" })).toHaveCount(0);

  await nav.getByRole("link", { name: "Indicadores", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Indicadores", exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Indicadores de obra" }).click();
  await expect(page.getByRole("heading", { name: "Indicadores de obra" })).toBeVisible();

  await nav.getByRole("link", { name: "Requerimientos" }).click();
  await expect(page.getByRole("heading", { name: "Requerimientos" })).toBeVisible();
  await page.goto("/gerencia/requerimientos/t-1");
  await expect(page.getByText("Vista de solo lectura")).toBeVisible();
  await expect(page.getByRole("button", { name: "Agregar responsable" })).toHaveCount(0);

  // No puede entrar a la sección del Coordinador.
  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/gerencia$/);
});

test("el Coordinador carga una obra nueva con sus unidades desde la plantilla Excel", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  await page.getByRole("button", { name: "Cargar obra desde plantilla" }).click();
  const dialog = page.getByRole("dialog");

  const download = page.waitForEvent("download");
  await dialog.getByRole("link", { name: "Descargar plantilla" }).click();
  expect((await download).suggestedFilename()).toBe("plantilla-obra-nueva-postventaxis.xlsx");

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["Campo", "Valor", "Ayuda"],
    ["Nombre de la obra", "Condominio Las Lomas", ""],
    ["Código de obra", "LOM", ""],
    ["Tipo de obra", "Habitacional en Altura (Edificios)", ""],
    ["Zona", "PostVenta Sur", ""],
    ["Dirección", "Camino Real 100", ""],
    ["Comuna", "Temuco", ""],
    ["Ubicación", "-38.7359, -72.5904", ""],
    ["Fecha Recepción Provisoria", "15-08-2026", ""],
    ["Cantidad Pisos", 1, ""],
    [],
    ["CONFIGURACIÓN DE UNIDADES (genera la hoja Unidades)", "", ""],
    ["Cantidad de bloques / torres", 1, ""],
  ]), "Obra");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["Tipo", "Torre", "Piso", "Número", "Fecha entrega a propietario", "Fecha Recepción Provisoria", "Fecha Recepción Final Municipal", "Correo propietario", "Nombre propietario", "Teléfono propietario"],
    ["Departamento", "A", "1", "101", "", "", "", "nueva.duena@correo.cl", "Elena Paz", "+56 9 1212 3434"],
    ["Departamento", "A", "1", "102", "", "", "", "", "", ""],
    ["Espacio común", "", "-1", "Quincho", "", "", "", "", "", ""],
    ["Casa", "", "", "7", "", "", "", "", "", ""],
  ]), "Unidades");
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
  await page.locator("#project-template-file").setInputFiles({ name: "obra.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });

  await expect(dialog.getByText("Condominio Las Lomas · LOM")).toBeVisible();
  await expect(dialog.getByText(/unidades listas para crear/)).toContainText("3");
  await expect(dialog.getByText(/Fila 5/)).toContainText("no admite unidades de tipo Casa");
  await dialog.getByRole("button", { name: "Crear obra y 3 unidades" }).click();

  await expect(page.getByText(/Obra "Condominio Las Lomas" creada con 3 unidades y 1 propietario nuevo\. 1 fila con errores quedó fuera/)).toBeVisible();
  await page.getByRole("link", { name: "Condominio Las Lomas · LOM" }).click();
  await expect(page.getByText("Espacio común: Quincho (piso -1)")).toBeVisible();
  await expect(page.getByText("Elena Paz")).toBeVisible();
});

test("una obra habitacional mixta se carga con casas de dirección propia, departamentos y locales", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/obras");
  await page.getByRole("button", { name: "Cargar obra desde plantilla" }).click();
  const dialog = page.getByRole("dialog");

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["Campo", "Valor", "Ayuda"],
    ["Nombre de la obra", "Barrio Los Aromos", ""],
    ["Código de obra", "ARO", ""],
    ["Tipo de obra", "Habitacional Mixto (Casas-Edificios-Locales Com)", ""],
    ["Zona", "PostVenta Centro", ""],
    ["Dirección", "Av. Central 200", ""],
    ["Comuna", "Colina", ""],
    ["Ubicación", "-33.2, -70.67", ""],
  ]), "Obra");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["Tipo", "Torre", "Piso", "Número", "Fecha entrega a propietario", "Fecha Recepción Provisoria", "Fecha Recepción Final Municipal", "Correo propietario", "Nombre propietario", "Teléfono propietario", "Dirección"],
    ["Casa", "", "", "1", "", "", "", "", "", "", "Los Aromos 1450"],
    ["Departamento", "A", "1", "101", "", "", "", "", "", "", ""],
    ["Local", "", "1", "L1", "", "", "", "", "", "", "Av. Central 220"],
  ]), "Unidades");
  const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
  await expect(dialog.getByRole("button", { name: "Cargar plantilla completada" })).toBeEnabled();
  await page.locator("#project-template-file").setInputFiles({ name: "mixta.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });

  await expect(dialog.getByText("Barrio Los Aromos · ARO")).toBeVisible();
  await expect(dialog.getByText("Habitacional mixto")).toBeVisible();
  await dialog.getByRole("button", { name: "Crear obra y 3 unidades" }).click();
  await page.getByRole("link", { name: "Barrio Los Aromos · ARO" }).click();
  await expect(page.getByText("Los Aromos 1450")).toBeVisible();
  await expect(page.getByText("Av. Central 220")).toBeVisible();
  await expect(page.getByText("Torre A 101")).toBeVisible();
});
