import { expect, test } from "@playwright/test";
import { loginAs, patchRecord } from "./helpers";

// El encabezado del detalle muestra de qué unidad viene el requerimiento, junto al folio y el estado.

test("cada perfil del personal ve la unidad del requerimiento en el encabezado", async ({ page, context }) => {
  await loginAs(context, "u-admin", "ADMIN");
  await page.goto("/admin/requerimientos/t-1");
  await expect(page.getByTestId("ticket-unit")).toHaveText("Torre A 704 · Edificio Mirador Central");

  await context.clearCookies();
  await loginAs(context, "u-enc-sur", "ENCARGADO");
  await page.goto("/encargado/tickets/t-3");
  await expect(page.getByTestId("ticket-unit")).toHaveText("Casa 12 · Condominio Los Robles");

  await context.clearCookies();
  await loginAs(context, "u-gerente", "GERENTE");
  await page.goto("/gerencia/requerimientos/t-4");
  await expect(page.getByTestId("ticket-unit")).toHaveText("Torre B 302 · Edificio Mirador Central");
});

test("un espacio común y un local muestran su nombre; otra zona sigue sin verse", async ({ page, context }) => {
  await loginAs(context, "u-sup-centro", "SUPERVISOR");
  await page.goto("/supervisor");
  await patchRecord(page, "tickets", "t-5", { unitId: "un-mir-quincho" });
  await page.goto("/supervisor/tickets/t-5");
  await expect(page.getByTestId("ticket-unit")).toHaveText("Espacio común: Quincho junto a la piscina (piso -1) · Edificio Mirador Central");

  await patchRecord(page, "tickets", "t-6", { unitId: "un-retail-1" });
  await page.goto("/supervisor/tickets/t-6");
  await expect(page.getByTestId("ticket-unit")).toHaveText("Local 3 · Centro Comercial Demo");

  // t-3 es de la zona Sur: el Supervisor de Centro no lo ve, ni su unidad.
  await page.goto("/supervisor/tickets/t-3");
  await expect(page.getByText("No encontramos este requerimiento en tus zonas")).toBeVisible();
  await expect(page.getByTestId("ticket-unit")).toHaveCount(0);
});
