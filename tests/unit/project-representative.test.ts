import { describe, expect, it } from "vitest";
import { createSeedState, reducer } from "@/data/store";
import { fieldErrors, representativeSchema } from "@/lib/schemas";

describe("representante de la obra", () => {
  it("normaliza teléfono y correo, y deja vacíos como null", () => {
    const parsed = representativeSchema.safeParse({ name: " Patricia Lagos ", role: "", phone: "9 5555 1212", email: " Admin@Edificio.CL " });
    expect(parsed.success && parsed.data).toEqual({ name: "Patricia Lagos", role: null, phone: "+56 9 5555 1212", email: "admin@edificio.cl" });
  });

  it("exige nombre y al menos un medio de contacto válido", () => {
    expect(fieldErrors(representativeSchema.safeParse({ name: "", role: "", phone: "", email: "" }).error!)).toMatchObject({
      name: "Escribe el nombre del representante.",
      phone: "Indica al menos un teléfono o un correo.",
    });
    expect(fieldErrors(representativeSchema.safeParse({ name: "Ana", role: "", phone: "123", email: "" }).error!)).toHaveProperty("phone");
    expect(fieldErrors(representativeSchema.safeParse({ name: "Ana", role: "", phone: "", email: "no-es-correo" }).error!)).toHaveProperty("email");
    expect(representativeSchema.safeParse({ name: "Ana", role: "", phone: "", email: "ana@correo.cl" }).success).toBe(true);
  });

  it("se guarda y se quita solo en su obra", () => {
    const state = createSeedState();
    const representative = { name: "Juan Pérez", role: "Conserje", phone: "+56 9 1111 2222", email: null };
    const withRep = reducer(state, { type: "SET_PROJECT_REPRESENTATIVE", projectId: "p-bosque", representative });
    expect(withRep.projects.find((project) => project.id === "p-bosque")?.representative).toEqual(representative);
    expect(withRep.projects.filter((project) => project.id !== "p-bosque")).toEqual(state.projects.filter((project) => project.id !== "p-bosque"));
    const removed = reducer(withRep, { type: "SET_PROJECT_REPRESENTATIVE", projectId: "p-bosque", representative: null });
    expect(removed.projects.find((project) => project.id === "p-bosque")?.representative).toBeNull();
  });
});
