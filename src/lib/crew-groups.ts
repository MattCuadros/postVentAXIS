import type { WorkCrew } from "@/types/domain";

export interface CrewGroup {
  label: string;
  crews: WorkCrew[];
}

export const INTERNAL_CREWS_LABEL = "Equipos internos";
export const NO_SPECIALTY_LABEL = "Sin especialidad registrada";

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/** Primero los equipos internos, luego cada especialidad de la A a la Z y al final los que no la tienen. */
export function groupCrewsBySpecialty(crews: WorkCrew[]): CrewGroup[] {
  const internal: CrewGroup = { label: INTERNAL_CREWS_LABEL, crews: [] };
  const missing: CrewGroup = { label: NO_SPECIALTY_LABEL, crews: [] };
  const specialties: CrewGroup[] = [];

  for (const crew of crews.toSorted((a, b) => collator.compare(a.name.trim(), b.name.trim()))) {
    const specialty = crew.specialty?.trim().replace(/\s+/g, " ");
    if (crew.type === "INTERNO") internal.crews.push(crew);
    else if (!specialty) missing.crews.push(crew);
    else {
      // «Pintura» y «PINTURA» son la misma especialidad.
      const group = specialties.find((item) => collator.compare(item.label, specialty) === 0);
      if (group) group.crews.push(crew);
      else specialties.push({ label: specialty, crews: [crew] });
    }
  }

  specialties.sort((a, b) => collator.compare(a.label, b.label));
  return [internal, ...specialties, missing].filter((group) => group.crews.length > 0);
}
