import { expect, test } from "@playwright/test";
import { loginAs, savedState } from "./helpers";

test("el Jefe PostVenta programa un trabajo con fecha pasada", async ({ page, context }) => {
  await loginAs(context, "u-enc-centro", "ENCARGADO");
  await page.goto("/encargado/tickets/t-5");
  await page.getByRole("button", { name: "Programar trabajo" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Fecha del trabajo").fill("2026-09-10");
  await dialog.getByLabel("Hora").fill("10:00");
  await expect(dialog.getByText("Es una fecha pasada")).toBeVisible();
  await dialog.getByRole("button", { name: "Programar", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByText(/Trabajo programado para el .*10:00/).first()).toBeVisible();
  const state = (await savedState(page)).state;
  expect(state.tickets.find((ticket: { id: string }) => ticket.id === "t-5")).toMatchObject({ status: "PROGRAMADO", scheduledDate: "2026-09-10", scheduledTime: "10:00" });
});

test("el Supervisor sigue sin poder programar en una fecha pasada", async ({ page, context }) => {
  await loginAs(context, "u-sup-centro", "SUPERVISOR");
  await page.goto("/supervisor/tickets/t-5");
  await page.getByRole("button", { name: "Programar trabajo" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Fecha del trabajo").fill("2026-09-10");
  await dialog.getByLabel("Hora").fill("10:00");
  await dialog.getByRole("button", { name: "Programar", exact: true }).click();
  await expect(dialog.getByText("La fecha no puede ser pasada.")).toBeVisible();
});
