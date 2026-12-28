import { describe, expect, it } from "vitest";
import { groupCrewsBySpecialty } from "@/lib/crew-groups";
import type { WorkCrew } from "@/types/domain";

const crew = (name: string, specialty: string | null, type: WorkCrew["type"] = "SUBCONTRATO"): WorkCrew => ({
  id: name, name, type, specialty, contactName: "", phone: "", zoneId: "z", projectIds: [],
});

describe("groupCrewsBySpecialty", () => {
  it("ordena especialidades y equipos de la A a la Z, internos primero y sin especialidad al final", () => {
    const crews = [
      crew("Zeta SpA", "Tabiquería"), crew("Sin dato", " "), crew("Beta", "Pintura"), crew("álamo", "PINTURA "),
      crew("Cuadrilla 10", null, "INTERNO"), crew("Cuadrilla 2", null, "INTERNO"), crew("Eme", "Áridos"),
    ];
    const antes = crews.map((item) => item.name);
    expect(groupCrewsBySpecialty(crews).map((group) => [group.label, ...group.crews.map((item) => item.name)])).toEqual([
      ["Equipos internos", "Cuadrilla 2", "Cuadrilla 10"],
      ["Áridos", "Eme"],
      ["PINTURA", "álamo", "Beta"],
      ["Tabiquería", "Zeta SpA"],
      ["Sin especialidad registrada", "Sin dato"],
    ]);
    expect(crews.map((item) => item.name)).toEqual(antes);
    expect(groupCrewsBySpecialty([])).toEqual([]);
  });
});
