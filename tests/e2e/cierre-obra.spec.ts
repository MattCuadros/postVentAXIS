import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

const REGISTER = [
  "AXIS Desarrollos Constructivos",
  "REGISTRO DE SUBCONTRATOS – CIERRE DE OBRA",
  "",
  "Razón social;RUT;Especialidad;Nombre contacto;Teléfono;Correo;Obra (código);Fecha evaluación;Nota final;Categoría;Recomienda",
  "Pinturas del Sur SpA;12.345.678-5;Pintura;Ana Pérez;912345678;ana@pinturas.cl;MIR;30-11-2026;6,1;A;Sí",
].join("\r\n");

const PLANOS_LINK = "https://drive.google.com/drive/folders/0B1xYzAbCdEfGhPlanos?usp=drive_link";

test("el administrador de obra carga documentos de cierre y el superadministrador los revisa e importa los subcontratos", async ({ page, context }) => {
  await loginAs(context, "u-admin-obra", "ADMIN_OBRA");
  await page.goto("/admin-obra/cierre");
  await expect(page.getByRole("heading", { name: "Cierre de obra" })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByRole("link", { name: "Ver checklist de Edificio Mirador Central" }).click();

  const planos = page.getByRole("listitem", { name: "Planos as-built" });
  // Los documentos van como enlace al Google Drive de Axis: no hay subida de archivos.
  await expect(planos.getByRole("button", { name: "Cargar archivo" })).toHaveCount(0);
  await planos.getByRole("button", { name: "Agregar enlace de Drive" }).click();
  const linkDialog = page.getByRole("dialog");
  await linkDialog.getByLabel("Nombre del documento").fill("Planos as-built arquitectura");
  await linkDialog.getByLabel("Enlace de Google Drive").fill("https://www.dropbox.com/s/planos.pdf");
  await linkDialog.getByRole("button", { name: "Guardar enlace" }).click();
  await expect(linkDialog.getByText("Debe ser un enlace de Google Drive (drive.google.com o docs.google.com).")).toBeVisible();
  await expect(linkDialog.getByText("Confirma que el enlace está compartido con Axis DC.")).toBeVisible();
  await linkDialog.getByLabel("Enlace de Google Drive").fill(PLANOS_LINK);
  await expect(linkDialog.getByText("Carpeta de Google Drive reconocido.")).toBeVisible();
  await linkDialog.getByRole("checkbox").check();
  await linkDialog.getByRole("button", { name: "Guardar enlace" }).click();
  await expect(page.getByText("Planos as-built arquitectura agregado en Planos as-built.")).toBeVisible();
  await expect(planos.getByText("Por revisar").first()).toBeVisible();
  await expect(planos.getByRole("link", { name: "Abrir en Drive" })).toHaveAttribute("href", PLANOS_LINK);

  const actas = page.getByRole("listitem", { name: "Actas de entrega" });
  await actas.getByRole("button", { name: "No aplica" }).click();
  await page.getByRole("dialog").getByLabel("Motivo").fill("Se entregan por la inmobiliaria");
  await page.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
  await expect(actas.getByText("No aplica: Se entregan por la inmobiliaria")).toBeVisible();

  // El registro de subcontratos (Excel liviano) sí se carga directo en la página.
  const registro = page.getByRole("listitem", { name: "Registro de subcontratos" });
  await registro.getByLabel("Archivo para Registro de subcontratos").setInputFiles({ name: "registro.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByText("El registro de subcontratos debe ser la planilla Excel (.xlsx, .xls o .csv).")).toBeVisible();
  await registro.getByLabel("Archivo para Registro de subcontratos").setInputFiles({ name: "registro.csv", mimeType: "text/csv", buffer: Buffer.from(`\uFEFF${REGISTER}`) });
  await expect(registro.getByText("registro.csv")).toBeVisible();
  await expect(registro.getByRole("button", { name: "Importar a Equipos de trabajo" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Importar planilla" })).toHaveCount(0);

  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/cierre/p-mirador");
  const planosAdmin = page.getByRole("listitem", { name: "Planos as-built" });
  await planosAdmin.getByRole("button", { name: "Observar" }).click();
  await page.getByRole("dialog").getByLabel("Observación").fill("Faltan los planos de clima");
  await page.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
  await expect(planosAdmin.getByText("Observación: Faltan los planos de clima")).toBeVisible();
  await planosAdmin.getByRole("button", { name: "Aprobar" }).click();
  await expect(planosAdmin.getByText("Aprobado", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/2 de 8 documentos listos/)).toBeVisible();

  await page.getByRole("listitem", { name: "Registro de subcontratos" }).getByRole("button", { name: "Importar a Equipos de trabajo" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/1 subcontrato para Edificio Mirador Central: 1 nuevo/)).toBeVisible();
  await dialog.getByRole("button", { name: /^Importar/ }).click();
  await expect(page.getByText("Equipos de trabajo actualizados: 1 subcontrato nuevo y 0 actualizados.")).toBeVisible();

  await page.goto("/admin/equipos");
  const card = page.getByRole("listitem").filter({ hasText: "Pinturas del Sur SpA" });
  await expect(card).toContainText("Especialidad: Pintura");
  await expect(page.getByRole("listitem").filter({ hasText: "Ventanas del Pacífico Ltda." }).first()).toContainText("Especialidad: Ventanas y cristales de aluminio");

  await page.goto("/admin/cierre");
  await expect(page.getByRole("progressbar", { name: "Avance del cierre de Edificio Mirador Central" })).toHaveAttribute("aria-valuenow", "25");
});

test("el encargado consulta el cierre de las obras de su zona sin cargar ni aprobar", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/cierre/p-mirador");
  await expect(page.getByRole("heading", { name: /Cierre de obra · Edificio Mirador Central/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Agregar enlace de Drive" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Descargar plantilla" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Importar planilla" })).toBeVisible();
  await page.goto("/encargado/cierre/p-bosque");
  await expect(page.getByText("No encontramos esta obra")).toBeVisible();
});
