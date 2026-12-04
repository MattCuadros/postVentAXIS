import { describe, expect, it } from "vitest";
import { avatarErrorMessage } from "@/lib/avatar-image";

describe("avatarErrorMessage", () => {
  it("explica cada motivo sin detalles técnicos", () => {
    expect(avatarErrorMessage(new Error("MUY_GRANDE"))).toMatch(/MB/);
    expect(avatarErrorMessage(new Error("NO_ES_IMAGEN"))).toBe("No pudimos leer ese archivo. Elige una foto en JPG o PNG.");
    expect(avatarErrorMessage(new Error("SUBIDA"))).toBe("No pudimos guardar tu foto. Inténtalo de nuevo.");
    expect(avatarErrorMessage("cualquier cosa")).toBe("No pudimos guardar tu foto. Inténtalo de nuevo.");
  });
});
