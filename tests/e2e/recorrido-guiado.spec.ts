import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("bienvenida y recorrido guiado por capítulos del Jefe PostVenta", async ({ page, context }) => {
  // La bienvenida no se abre sola en navegadores automatizados: aquí se simula uno normal.
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado");
  await page.getByRole("button", { name: "¡Gracias, Sixa!" }).click();

  const welcome = page.getByRole("region", { name: "Bienvenida" });
  await expect(welcome.getByText(/te damos la bienvenida a PostventAXIS/)).toBeVisible();
  await welcome.getByRole("button", { name: "Empezar recorrido" }).click();
  await expect(welcome).toHaveCount(0);

  const tour = page.getByRole("complementary", { name: "Recorrido guiado" });
  await expect(tour.getByText("0 de 5 capítulos")).toBeVisible();
  await expect(tour.getByText(/resumen del día/)).toBeVisible();
  await tour.getByRole("button", { name: "Entendido" }).click();
  await expect(tour.getByText("1 de 5 capítulos")).toBeVisible();
  // Segundo capítulo abierto: se salta.
  await expect(tour.getByText(/avanza paso a paso/)).toBeVisible();
  await tour.getByRole("button", { name: "Saltar capítulo" }).click();
  await expect(tour.getByText("Saltado")).toBeVisible();
  // Tercero: lleva a su pantalla y el panel sigue abierto al navegar.
  await tour.getByRole("link", { name: "Ir a la pantalla" }).click();
  await expect(page).toHaveURL(/\/encargado\/documentos$/);
  await expect(tour.getByText("2 de 5 capítulos")).toBeVisible();

  // Al recargar continúa minimizable donde quedó, sin volver a dar la bienvenida.
  await page.reload();
  await expect(page.getByRole("region", { name: "Bienvenida" })).toHaveCount(0);
  await expect(tour.getByText("2 de 5 capítulos")).toBeVisible();
  await tour.getByRole("button", { name: "Minimizar" }).click();
  await page.getByRole("button", { name: "Recorrido guiado · 2 de 5" }).click();
  await tour.getByRole("button", { name: /saltar todo/ }).click();
  await expect(tour).toHaveCount(0);

  // Desde Ayuda se vuelve a abrir con lo que faltaba.
  await page.getByRole("button", { name: "Ayuda" }).click();
  await page.getByRole("menuitem", { name: /Recorrido guiado/ }).click();
  await expect(tour.getByText("2 de 5 capítulos")).toBeVisible();
  for (let index = 0; index < 3; index += 1) await tour.getByRole("button", { name: "Entendido" }).click();
  await expect(page.getByText("¡Terminaste el recorrido!")).toBeVisible();
});

test("«Ya conozco la app» descarta la bienvenida del propietario", async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await loginAs(context, "u-prop-1", "PROPIETARIO");
  await page.goto("/propietario");
  const welcome = page.getByRole("region", { name: "Bienvenida" });
  await expect(welcome.getByText(/5 capítulos/)).toBeVisible();
  await welcome.getByRole("button", { name: "Ya conozco la app" }).click();
  await page.reload();
  await expect(page.getByRole("heading").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Bienvenida" })).toHaveCount(0);
});
