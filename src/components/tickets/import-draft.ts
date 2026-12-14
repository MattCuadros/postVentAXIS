/**
 * Borrador editable de cada requerimiento leído de un documento: lo que el encargado revisa y
 * confirma antes de registrarlo. Se arma cruzando lo leído con obras, unidades y propietarios.
 */
import { matchCategory, matchOwner, matchProject, matchUnit, parseUnitHint } from "@/lib/document-import/match";
import { findTicketByRefs } from "@/lib/document-import/plan";
import { allowedUnitTypes, ownerLabel } from "@/lib/project-types";
import { sentenceCase, type ParsedDocument, type ParsedRequirement } from "@/lib/document-import/types";
import type { Project, Ticket, TicketCategory, Unit, UnitType, User } from "@/types/domain";

export interface ImportDraft {
  key: string;
  include: boolean;
  parsed: ParsedRequirement;
  projectId: string;
  unitMode: "existing" | "new";
  unitId: string;
  newUnit: { type: UnitType; tower: string; number: string };
  /**
   * "none": la unidad existe y no tiene propietario, y por ahora se deja así (opcional). Solo
   * puede darse con unitMode "existing"; al crear una unidad nueva el propietario es obligatorio.
   */
  ownerMode: "existing" | "new" | "none";
  ownerId: string;
  newOwner: { name: string; email: string; phone: string };
  categoryId: string;
  room: string;
  description: string;
  /** Ticket que ya tiene una referencia del documento: se avanza en vez de crear uno nuevo. */
  linkedTicketId: string | null;
  /** Fotos del documento (o agregadas en la revisión) que se adjuntan a este requerimiento. */
  photoIds: string[];
}

export interface DraftSources {
  projects: Project[];
  units: Unit[];
  users: User[];
  categories: TicketCategory[];
  tickets: Ticket[];
}

/** Defaults the owner picker from a unit, or from complete parsed owner data for a new unit. */
export function ownerDefaults(
  unit: Unit | null | undefined,
  parsed: ParsedRequirement,
  sources: Pick<DraftSources, "users">,
): Pick<ImportDraft, "ownerMode" | "ownerId"> {
  if (unit?.ownerId) return { ownerMode: "existing", ownerId: unit.ownerId };
  if (unit) return { ownerMode: "none", ownerId: "" };
  const matchedOwner = matchOwner(parsed.ownerEmail, sources.users, null);
  if (matchedOwner) return { ownerMode: "existing", ownerId: matchedOwner.id };
  const valid = !!parsed.ownerName?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.ownerEmail?.trim() ?? "") && !!parsed.ownerPhone?.trim();
  return valid ? { ownerMode: "new", ownerId: "" } : { ownerMode: "none", ownerId: "" };
}

/**
 * Borrador para quien no crea unidades ni propietarios (Supervisor): solo unidades existentes y
 * sin asignar propietario. La unidad ya registrada conserva el suyo.
 */
export function withoutNewRecords(draft: ImportDraft, units: Unit[]): ImportDraft {
  const unit = draft.unitMode === "existing" ? units.find((item) => item.id === draft.unitId) : undefined;
  return {
    ...draft,
    unitMode: "existing",
    unitId: unit ? unit.id : "",
    ...(unit?.ownerId ? { ownerMode: "existing" as const, ownerId: unit.ownerId } : { ownerMode: "none" as const, ownerId: "" }),
  };
}

function titleCaseName(value: string | null): string {
  if (!value) return "";
  return value
    .toLocaleLowerCase("es")
    .split(/\s+/)
    .map((word) => word.charAt(0).toLocaleUpperCase("es") + word.slice(1))
    .join(" ");
}

export function buildDrafts(document: ParsedDocument, sources: DraftSources): ImportDraft[] {
  return document.requirements.map((parsed, index) => {
    const linked = parsed.externalRefs.length > 0 ? findTicketByRefs(sources.tickets, parsed.externalRefs) : undefined;
    const linkedUnit = linked ? sources.units.find((unit) => unit.id === linked.unitId) : undefined;
    const project = linkedUnit
      ? sources.projects.find((item) => item.id === linkedUnit.projectId) ?? null
      : matchProject(parsed.projectHint, sources.projects);
    const projectUnits = project ? sources.units.filter((unit) => unit.projectId === project.id) : [];
    const unit = linkedUnit ?? matchUnit(parsed.unitHint, projectUnits);
    const hint = parseUnitHint(parsed.unitHint);
    const permitted = project ? allowedUnitTypes(project.type) : ["CASA" as UnitType];
    const category = matchCategory([parsed.item, parsed.problem, parsed.description], sources.categories);
    const description = parsed.description ?? [parsed.item, parsed.problem].filter(Boolean).join(": ");

    return {
      key: `${index}-${parsed.externalRefs.join("|")}`,
      include: true,
      parsed,
      projectId: project?.id ?? "",
      unitMode: unit || !project ? "existing" : "new",
      unitId: unit?.id ?? "",
      newUnit: { type: hint && permitted.includes(hint.type) ? hint.type : permitted[0], tower: hint?.tower ?? "", number: hint?.number ?? "" },
      // Unidad existente sin propietario: se deja "sin asignar" por defecto (es opcional); una
      // unidad nueva siempre necesita uno.
      ...ownerDefaults(unit, parsed, sources),
      newOwner: {
        name: titleCaseName(parsed.ownerName),
        email: parsed.ownerEmail ?? "",
        phone: parsed.ownerPhone ?? "",
      },
      categoryId: linked?.categoryId ?? category?.id ?? "",
      room: linked?.room ?? (parsed.room ? sentenceCase(parsed.room) : ""),
      description: linked?.description ?? description,
      linkedTicketId: linked?.id ?? null,
      photoIds: [],
    };
  });
}

/** Errores de un borrador que impiden registrarlo (en español, por campo). */
export function draftErrors(draft: ImportDraft, sources?: DraftSources): Record<string, string> {
  if (draft.linkedTicketId) return {};
  const errors: Record<string, string> = {};
  const project = sources?.projects.find((item) => item.id === draft.projectId);
  const person = project ? ownerLabel(project.type).toLocaleLowerCase("es") : "propietario / administrador";
  if (!draft.projectId) errors.project = "Elige la obra.";
  if (draft.unitMode === "existing" && !draft.unitId) errors.unit = "Elige la unidad o crea una nueva.";
  if (draft.unitMode === "new" && !draft.newUnit.number.trim()) errors.unit = "Indica el número de la unidad nueva.";
  // El propietario es obligatorio al crear una unidad; opcional al completar una existente sin
  // propietario ("none" = se deja así). Si se eligió asignar uno, tiene que quedar completo.
  const selectedUnit = draft.unitMode === "existing" ? sources?.units.find((unit) => unit.id === draft.unitId) : undefined;
  // La tarjeta oculta el selector de propietario cuando la unidad existente ya tiene uno.
  const ownerIsVisible = draft.unitMode === "new" || (!!selectedUnit && !selectedUnit.ownerId);
  if (ownerIsVisible && draft.ownerMode !== "none") {
    if (draft.ownerMode === "existing" && !draft.ownerId) errors.owner = `Elige el ${person} o crea uno nuevo.`;
    if (draft.ownerMode === "new") {
      if (!draft.newOwner.name.trim()) errors.owner = `Indica el nombre del ${person}.`;
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.newOwner.email.trim())) errors.owner = `Indica un correo válido del ${person}.`;
      else if (!draft.newOwner.phone.trim()) errors.owner = `Indica el teléfono del ${person}.`;
    }
  }
  if (!draft.categoryId) errors.category = "Elige el origen de la falla.";
  if (!draft.room.trim()) errors.room = "Indica el recinto.";
  if (draft.description.trim().length < 10) errors.description = "Describe la falla (mínimo 10 caracteres).";
  return errors;
}
