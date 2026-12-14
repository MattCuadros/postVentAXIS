import type { ProjectType, UnitType } from "@/types/domain";

export const PROJECT_TYPES: ProjectType[] = ["HABITACIONAL_EXTENSION", "HABITACIONAL_ALTURA", "HABITACIONAL_MIXTO", "RETAIL", "INSTITUCIONAL", "URBANIZACION", "OFICINAS", "INDUSTRIAL", "OTRO"];

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  HABITACIONAL_EXTENSION: "Habitacional extensión",
  HABITACIONAL_ALTURA: "Habitacional altura",
  HABITACIONAL_MIXTO: "Habitacional mixto",
  RETAIL: "Retail",
  INSTITUCIONAL: "Institucional",
  URBANIZACION: "Urbanización",
  OFICINAS: "Oficinas",
  INDUSTRIAL: "Industrial",
  OTRO: "Otro",
};

export const UNIT_TYPE_LABEL: Record<UnitType, string> = {
  CASA: "Casa", DEPARTAMENTO: "Departamento", LOCAL: "Local", OFICINA: "Oficina", RECINTO: "Recinto", SECTOR: "Sector", BODEGA: "Bodega", ESPACIO_COMUN: "Espacio común",
};

const UNIT_TYPES_BY_PROJECT: Record<ProjectType, UnitType[]> = {
  HABITACIONAL_EXTENSION: ["CASA", "ESPACIO_COMUN"],
  HABITACIONAL_ALTURA: ["DEPARTAMENTO", "LOCAL", "BODEGA", "ESPACIO_COMUN"],
  HABITACIONAL_MIXTO: ["CASA", "DEPARTAMENTO", "LOCAL", "BODEGA", "ESPACIO_COMUN"],
  RETAIL: ["LOCAL", "BODEGA", "ESPACIO_COMUN"],
  INSTITUCIONAL: ["RECINTO", "ESPACIO_COMUN"],
  URBANIZACION: ["SECTOR", "ESPACIO_COMUN"],
  OFICINAS: ["OFICINA", "LOCAL", "BODEGA", "ESPACIO_COMUN"],
  INDUSTRIAL: ["RECINTO", "ESPACIO_COMUN"],
  OTRO: ["RECINTO", "CASA", "DEPARTAMENTO", "LOCAL", "OFICINA", "SECTOR", "BODEGA", "ESPACIO_COMUN"],
};

/** Toda obra admite espacios comunes (último de la lista, para que no sea el tipo por defecto). */
export function allowedUnitTypes(projectType: ProjectType): UnitType[] {
  return UNIT_TYPES_BY_PROJECT[projectType];
}

export function unitFields(unitType: UnitType): { tower: boolean; floor: boolean; number: boolean; freeText: boolean } {
  switch (unitType) {
    case "CASA": return { tower: false, floor: false, number: true, freeText: false };
    case "DEPARTAMENTO": return { tower: true, floor: true, number: true, freeText: false };
    case "OFICINA": return { tower: true, floor: true, number: true, freeText: false };
    case "LOCAL": return { tower: false, floor: true, number: true, freeText: false };
    case "RECINTO": return { tower: false, floor: true, number: false, freeText: true };
    case "SECTOR": return { tower: false, floor: false, number: false, freeText: true };
    case "BODEGA": return { tower: true, floor: true, number: true, freeText: false };
    case "ESPACIO_COMUN": return { tower: true, floor: true, number: false, freeText: true };
  }
}

/** Casas y locales pueden tener dirección propia (número municipal), distinta de la de la obra. */
export function unitHasAddress(unitType: UnitType): boolean {
  return unitType === "CASA" || unitType === "LOCAL";
}

export function ownerLabel(projectType: ProjectType): "Propietario" | "Administrador" {
  return projectType === "HABITACIONAL_EXTENSION" || projectType === "HABITACIONAL_ALTURA" || projectType === "HABITACIONAL_MIXTO" ? "Propietario" : "Administrador";
}
