import { expect, test } from "@playwright/test";

test.describe("Instalar la app", () => {
  test("/instalar se abre sin sesión y muestra cómo instalar", async ({ page }) => {
    await page.goto("/instalar");
    await expect(page).toHaveURL(/\/instalar$/);
    await expect(page.getByRole("heading", { name: "Instala PostventAXIS" })).toBeVisible();
    // En el navegador de pruebas no hay aviso de instalación: aparecen los pasos a mano.
    await expect(page.getByText("Así la instalas")).toBeVisible();
    await expect(page.getByRole("link", { name: "Entrar sin instalar" })).toHaveAttribute("href", "/login");
  });

  test("con el aviso del navegador, un solo botón instala", async ({ page }) => {
    await page.goto("/instalar");
    await page.evaluate(() => {
      const fake = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {},
        userChoice: Promise.resolve({ outcome: "accepted" as const }),
      });
      window.dispatchEvent(fake);
    });
    await page.getByRole("button", { name: "Instalar PostventAXIS" }).click();
    await expect(page.getByText("PostventAXIS ya está instalada.")).toBeVisible();
  });

  test("el manifiesto declara la app instalable", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBeTruthy();
    const manifest = await res.json();
    expect(manifest.name).toBe("PostventAXIS");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  });
});
