/**
 * Fuente única de verdad para quién puede ver, reportar y firmar por una unidad: el titular
 * (`Unit.ownerId`) y sus responsables (`UnitResponsible[]`: familiares, representante, comité o administración del edificio, que vale
 * para toda la obra).
 * Funciones puras, usadas tanto por la interfaz como por la capa `src/data/`.
 */
import type { Project, ResponsibleRelation, Unit, UnitResponsible, User } from "@/types/domain";

export const RESPONSIBLE_RELATION_LABEL: Record<ResponsibleRelation, string> = {
  FAMILIAR: "Familiar",
  REPRESENTANTE: "Representante",
  ADMIN_COMITE: "Administrador del recinto o presidente del comité",
  OTRO: "Otro",
};

/** El detalle (relationNote) es obligatorio para estas dos relaciones. */
export function relationNeedsNote(relation: ResponsibleRelation): boolean {
  return relation === "FAMILIAR" || relation === "OTRO";
}

/**
 * El administrador del recinto o presidente del comité actúa por todo el recinto: asignado en cualquier
 * unidad de la obra, puede ver, ingresar y (si se le permite firmar) firmar requerimientos de
 * todas las unidades de esa obra. Igual que `has_access_to_unit()` en Supabase (migración 0018).
 */
export function isProjectWide(relation: ResponsibleRelation): boolean {
  return relation === "ADMIN_COMITE";
}

/**
 * Responsables que valen para la unidad: los asignados a ella y los administradores del comité
 * asignados en otra unidad de la misma obra (requiere `units` para saber la obra de cada una).
 */
export function effectiveResponsibles(unit: Unit, responsibles: UnitResponsible[], units: Unit[] = []): UnitResponsible[] {
  const projectOf = new Map(units.map((item) => [item.id, item.projectId]));
  const common = isCommonArea(unit);
  return responsibles.filter((item) => (item.unitId === unit.id && (!common || isProjectWide(item.relation)))
    || (isProjectWide(item.relation) && (item.unitId === unit.id || projectOf.get(item.unitId) === unit.projectId)));
}

/**
 * Espacio común (quincho, sala multiuso…): sin propietario. Solo el administrador del recinto o presidente
 * del comité lo ve, ingresa requerimientos y firma (igual que `has_access_to_unit()`, migración 0019).
 */
export function isCommonArea(unit: Pick<Unit, "type">): boolean {
  return unit.type === "ESPACIO_COMUN";
}

/** En un espacio común solo se asigna al administrador del recinto o presidente del comité. */
export function relationAllowedForUnit(unit: Pick<Unit, "type">, relation: ResponsibleRelation): boolean {
  return !isCommonArea(unit) || relation === "ADMIN_COMITE";
}

/** Unidades donde la persona es titular o responsable (el comité: todas las de su obra). */
export function unitsForUser(user: User, units: Unit[], responsibles: UnitResponsible[]): Unit[] {
  const mine = responsibles.filter((item) => item.userId === user.id);
  const responsibleUnitIds = new Set(mine.map((item) => item.unitId));
  const projectOf = new Map(units.map((item) => [item.id, item.projectId]));
  const wideProjects = new Set(mine.filter((item) => isProjectWide(item.relation)).map((item) => projectOf.get(item.unitId)));
  return units.filter((unit) => wideProjects.has(unit.projectId)
    || (!isCommonArea(unit) && (unit.ownerId === user.id || responsibleUnitIds.has(unit.id))));
}

/** true si la persona puede ver y reportar requerimientos de esa unidad (titular o cualquier responsable). */
export function hasAccessToUnit(user: User, unit: Unit, responsibles: UnitResponsible[], units: Unit[] = []): boolean {
  if (unit.ownerId === user.id && !isCommonArea(unit)) return true;
  return effectiveResponsibles(unit, responsibles, units).some((item) => item.userId === user.id);
}

/** true si puede firmar la conformidad: el titular, o un responsable con `canSignConformity`. */
export function canSignForUnit(user: User, unit: Unit, responsibles: UnitResponsible[], units: Unit[] = []): boolean {
  if (unit.ownerId === user.id && !isCommonArea(unit)) return true;
  return effectiveResponsibles(unit, responsibles, units).some((item) => item.userId === user.id && item.canSignConformity);
}

/** true si al menos una persona (titular o responsable) puede firmar la conformidad de la unidad. */
export function someoneCanSign(unit: Unit, responsibles: UnitResponsible[], units: Unit[] = []): boolean {
  if (unit.ownerId !== null && !isCommonArea(unit)) return true;
  return effectiveResponsibles(unit, responsibles, units).some((item) => item.canSignConformity);
}

/** "Titular" o la calidad del responsable ("Familiar (hijo)", "Administrador del recinto o presidente del comité"). */
export function capacityOf(user: User, unit: Unit, responsibles: UnitResponsible[], units: Unit[] = []): string {
  if (unit.ownerId === user.id && !isCommonArea(unit)) return "Titular";
  const own = effectiveResponsibles(unit, responsibles, units).filter((item) => item.userId === user.id);
  const responsible = own.find((item) => item.unitId === unit.id) ?? own[0];
  if (!responsible) return "Titular";
  const label = RESPONSIBLE_RELATION_LABEL[responsible.relation];
  return relationNeedsNote(responsible.relation) && responsible.relationNote ? `${label} (${responsible.relationNote})` : label;
}

/**
 * Calidad de quien actuó, para guardar en el historial como texto fijo; null si esa persona no
 * es propietaria ni responsable de la unidad (ej. personal Axis, que no tiene "calidad").
 */
export function actorCapacityFor(user: User, unit: Unit, responsibles: UnitResponsible[], units: Unit[] = []): string | null {
  if (user.role !== "PROPIETARIO") return null;
  if (!hasAccessToUnit(user, unit, responsibles, units)) return null;
  return capacityOf(user, unit, responsibles, units);
}

/** Solo el superadministrador y el encargado de la zona de la unidad pueden gestionar sus responsables. */
export function canManageResponsibles(actor: User, unit: Unit, projects: Project[]): boolean {
  if (actor.role === "ADMIN") return true;
  if (actor.role !== "ENCARGADO") return false;
  const project = projects.find((item) => item.id === unit.projectId);
  return project !== undefined && actor.zoneIds.includes(project.zoneId);
}
