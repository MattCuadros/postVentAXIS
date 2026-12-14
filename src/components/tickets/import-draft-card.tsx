"use client";

import { ownerDefaults, withoutNewRecords, type ImportDraft, type DraftSources } from "@/components/tickets/import-draft";
import { AlertIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import type { DocumentPhoto } from "@/lib/document-import/extract";
import { DOCUMENT_PATH } from "@/lib/document-import/plan";
import { ownerLabel } from "@/lib/project-types";
import { formatDateAndTime, formatLongDate, unitLabel } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/ticket-status";
import { allowedUnitTypes, UNIT_TYPE_LABEL, unitFields } from "@/lib/project-types";
import type { DocumentKind, Project, UnitType, User } from "@/types/domain";

interface ImportDraftCardProps {
  index: number;
  draft: ImportDraft;
  kind: DocumentKind;
  projects: Project[];
  sources: DraftSources;
  errors: Record<string, string>;
  onChange: (draft: ImportDraft) => void;
  /** false (Supervisor): solo unidades existentes, sin crear unidades ni propietarios. */
  canCreateRecords?: boolean;
  /** Fotos del documento y las agregadas en la revisión, para elegir cuáles van con este requerimiento. */
  photos?: DocumentPhoto[];
}

/** Revisión de un requerimiento leído del documento: todo editable antes de registrarlo. */
export function ImportDraftCard({ index, draft, kind, projects, sources, errors, onChange, canCreateRecords = true, photos = [] }: ImportDraftCardProps) {
  const linked = draft.linkedTicketId ? sources.tickets.find((ticket) => ticket.id === draft.linkedTicketId) : undefined;
  const projectUnits = sources.units.filter((unit) => unit.projectId === draft.projectId);
  const project = projects.find((item) => item.id === draft.projectId);
  const permittedTypes = project ? allowedUnitTypes(project.type) : [];
  const unit = sources.units.find((item) => item.id === draft.unitId);
  const owners = sources.users.filter((user) => user.role === "PROPIETARIO" && user.active);
  const unitOwner = unit ? sources.users.find((user) => user.id === unit.ownerId) : undefined;
  const target = DOCUMENT_PATH[kind][DOCUMENT_PATH[kind].length - 1];
  const parsed = draft.parsed;

  function update(changes: Partial<ImportDraft>) {
    const next = { ...draft, ...changes };
    onChange(canCreateRecords ? next : withoutNewRecords(next, sources.units));
  }

  const readDates = [
    parsed.requestDate ? `Solicitud: ${formatLongDate(parsed.requestDate)}` : null,
    parsed.visit ? `Visita: ${formatDateAndTime(parsed.visit.date, parsed.visit.time)}` : null,
    parsed.execution.length > 0
      ? `Ejecución: ${parsed.execution.map((item) => formatDateAndTime(item.date, item.time)).join(" · ")}`
      : null,
    parsed.repairDate ? `Reparación: ${formatLongDate(parsed.repairDate)}` : null,
  ].filter(Boolean);

  return (
    <section
      tabIndex={-1}
      className={cn(
        "rounded-lg border bg-surface p-5 shadow-card transition-opacity",
        draft.include ? "border-line-soft" : "border-dashed border-line opacity-60",
      )}
      aria-label={`Requerimiento ${index + 1}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base text-ink">Requerimiento {index + 1}</h3>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {linked
              ? `Se enlaza con ${linked.folio}: avanza hasta "${STATUS_LABEL[target]}".`
              : `Se crea un requerimiento en estado "${STATUS_LABEL[target]}".`}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-secondary">
          <input type="checkbox" checked={draft.include} onChange={(event) => update({ include: event.target.checked })} />
          Incluir
        </label>
      </header>

      {parsed.warnings.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {parsed.warnings.map((warning) => (
            <li key={warning} className="flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertIcon className="mt-px h-4 w-4 shrink-0" />
              {warning}
            </li>
          ))}
        </ul>
      )}

      {draft.include && (
        <div className="mt-4 flex flex-col gap-4">
          {linked ? (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-sm text-ink">
              <span className="font-bold text-accent">{linked.folio}</span>
              <StatusBadge status={linked.status} />
              <span className="text-ink-secondary">
                {[projects.find((project) => project.id === draft.projectId)?.name, unit ? unitLabel(unit) : null].filter(Boolean).join(" · ")}
              </span>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Obra"
                  name={`project-${draft.key}`}
                  value={draft.projectId}
                  error={errors.project}
                  onChange={(event) => {
                    const projectId = event.target.value;
                    const parsedProject = projects.find((item) => item.id === projectId);
                    const inferredUnit = parsedProject
                      ? sources.units.find((item) => item.projectId === parsedProject.id && item.id === draft.unitId)
                      : undefined;
                    update({ projectId, unitId: inferredUnit?.id ?? "", unitMode: inferredUnit ? "existing" : parsedProject ? "new" : "existing", ...ownerDefaults(inferredUnit, draft.parsed, sources) });
                  }}
                >
                  <option value="">{parsed.projectHint ? `Leído: "${parsed.projectHint}" · elige la obra` : "Elige la obra"}</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>{project.name}</option>
                  ))}
                </Select>
                <Select
                  label="Unidad"
                  name={`unit-${draft.key}`}
                  value={draft.unitMode === "new" ? "__new" : draft.unitId}
                  error={errors.unit}
                  disabled={!draft.projectId}
                  onChange={(event) => {
                    if (event.target.value === "__new") {
                      update({ unitMode: "new", unitId: "", ...ownerDefaults(undefined, draft.parsed, sources) });
                      return;
                    }
                    const chosen = projectUnits.find((item) => item.id === event.target.value);
                    update({
                      unitMode: "existing",
                      unitId: event.target.value,
                      ...ownerDefaults(chosen, draft.parsed, sources),
                    });
                  }}
                >
                  <option value="">{parsed.unitHint ? `Leído: "${parsed.unitHint}" · elige la unidad` : "Elige la unidad"}</option>
                  {projectUnits.map((item) => (
                    <option key={item.id} value={item.id}>{unitLabel(item)}</option>
                  ))}
                  {canCreateRecords && <option value="__new">+ Crear unidad nueva</option>}
                </Select>
              </div>

              {draft.unitMode === "existing" && unitOwner && (
                <p className="-mt-2 text-xs text-ink-meta">{project ? ownerLabel(project.type) : "Propietario / Administrador"} registrado: {unitOwner.name}</p>
              )}

              {draft.unitMode === "new" && (
                <div className="rounded-md bg-surface-secondary p-4">
                  <p className="mb-3 text-xs font-bold text-ink-secondary">Unidad nueva en la obra</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Select
                      label="Tipo"
                      name={`unit-type-${draft.key}`}
                      value={draft.newUnit.type}
                      onChange={(event) => update({ newUnit: { ...draft.newUnit, type: event.target.value as UnitType } })}
                    >
                      {permittedTypes.map((type) => <option key={type} value={type}>{UNIT_TYPE_LABEL[type]}</option>)}
                    </Select>
                    {unitFields(draft.newUnit.type).tower && (
                      <Input
                        label="Torre"
                        name={`unit-tower-${draft.key}`}
                        value={draft.newUnit.tower}
                        onChange={(event) => update({ newUnit: { ...draft.newUnit, tower: event.target.value } })}
                      />
                    )}
                    <Input
                      label={unitFields(draft.newUnit.type).freeText ? "Nombre" : "Número"}
                      name={`unit-number-${draft.key}`}
                      value={draft.newUnit.number}
                      onChange={(event) => update({ newUnit: { ...draft.newUnit, number: event.target.value } })}
                    />
                  </div>
                  <div className="mt-3">
                  <OwnerPicker draft={draft} owners={owners} error={errors.owner} allowNone={false} label={project ? ownerLabel(project.type) : "Propietario / Administrador"} onChange={update} />
                  </div>
                </div>
              )}

              {draft.unitMode === "existing" && unit && !unitOwner && canCreateRecords && (
                <div className="rounded-md bg-warning/10 p-4">
                  <p className="mb-3 text-xs font-bold text-warning">Esta unidad no tiene {project ? ownerLabel(project.type).toLocaleLowerCase("es") : "propietario / administrador"} registrado</p>
                  <OwnerPicker draft={draft} owners={owners} error={errors.owner} allowNone label={project ? ownerLabel(project.type) : "Propietario / Administrador"} onChange={update} />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Recinto"
                  name={`room-${draft.key}`}
                  value={draft.room}
                  error={errors.room}
                  onChange={(event) => update({ room: event.target.value })}
                />
                <Select
                  label="Origen de la falla"
                  name={`category-${draft.key}`}
                  value={draft.categoryId}
                  error={errors.category}
                  onChange={(event) => update({ categoryId: event.target.value })}
                >
                  <option value="">Elige el origen</option>
                  {sources.categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </Select>
              </div>
              <Textarea
                label="Descripción"
                name={`description-${draft.key}`}
                value={draft.description}
                error={errors.description}
                maxLength={2000}
                onChange={(event) => update({ description: event.target.value })}
              />
            </>
          )}

          {photos.length > 0 && (
            <fieldset>
              <legend className="text-sm font-bold text-ink">
                Fotos de este requerimiento
                <span className="ml-2 font-normal text-ink-secondary">
                  {draft.photoIds.length === 0 ? "ninguna elegida" : `${draft.photoIds.length} elegida${draft.photoIds.length === 1 ? "" : "s"}`}
                </span>
              </legend>
              <p className="mt-0.5 text-xs text-ink-secondary">Toca las fotos que muestran esta falla; una foto puede ir en varios requerimientos.</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {photos.map((photo, photoIndex) => {
                  const selected = draft.photoIds.includes(photo.id);
                  return (
                    <li key={photo.id}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        aria-label={`Foto ${photoIndex + 1}`}
                        title={`Foto ${photoIndex + 1}`}
                        onClick={() => update({ photoIds: selected ? draft.photoIds.filter((id) => id !== photo.id) : [...draft.photoIds, photo.id] })}
                        className={cn(
                          "relative block h-20 w-20 overflow-hidden rounded-md border-2 bg-surface-muted transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                          selected ? "border-accent" : "border-line-soft opacity-70 hover:opacity-100",
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- imagen leída en el navegador */}
                        <img src={photo.dataUrl} alt="" className="h-full w-full object-cover" />
                        <span className={cn("absolute left-1 top-1 rounded-pill px-1.5 text-[11px] font-bold", selected ? "bg-accent text-white" : "bg-surface/90 text-ink")}>
                          {selected ? "✓ " : ""}{photoIndex + 1}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )}

          {(readDates.length > 0 || parsed.externalRefs.length > 0) && (
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-secondary">
              {readDates.map((line) => (
                <dd key={line}>{line}</dd>
              ))}
              {parsed.externalRefs.length > 0 && <dd>Referencias: {parsed.externalRefs.join(" · ")}</dd>}
            </dl>
          )}
        </div>
      )}
    </section>
  );
}

interface OwnerPickerProps {
  draft: ImportDraft;
  owners: User[];
  error?: string;
  /** true: la unidad ya existe y el propietario es opcional (ofrece "No asignar por ahora"). */
  allowNone: boolean;
  label: string;
  onChange: (changes: Partial<ImportDraft>) => void;
}

/** Select de propietario (existente, nuevo o, para unidades existentes, ninguno) con sus datos si es nuevo. */
function OwnerPicker({ draft, owners, error, allowNone, label, onChange }: OwnerPickerProps) {
  const value = draft.ownerMode === "new" ? "__new" : draft.ownerMode === "none" ? "" : draft.ownerId;
  const roleLabel = label.toLocaleLowerCase("es");

  return (
    <>
      <Select
        label={label}
        name={`owner-${draft.key}`}
        value={value}
        error={error}
        onChange={(event) => {
          if (event.target.value === "__new") onChange({ ownerMode: "new", ownerId: "" });
          else if (event.target.value === "") onChange({ ownerMode: allowNone ? "none" : "existing", ownerId: "" });
          else onChange({ ownerMode: "existing", ownerId: event.target.value });
        }}
      >
        <option value="">{allowNone ? "No asignar por ahora" : `Elige ${roleLabel}`}</option>
        {owners.map((owner) => (
          <option key={owner.id} value={owner.id}>{owner.name} · {owner.email}</option>
        ))}
        <option value="__new">+ Crear {roleLabel} con los datos leídos</option>
      </Select>
      {draft.ownerMode === "new" && draft.parsed.ownerFromSender && (
        <p className="mt-2 text-xs text-ink-meta">Leído del remitente del correo. Revisa que corresponda a {roleLabel}.</p>
      )}
      {draft.ownerMode === "new" && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Input
            label="Nombre"
            name={`owner-name-${draft.key}`}
            value={draft.newOwner.name}
            onChange={(event) => onChange({ newOwner: { ...draft.newOwner, name: event.target.value } })}
          />
          <Input
            label="Correo"
            name={`owner-email-${draft.key}`}
            type="email"
            value={draft.newOwner.email}
            onChange={(event) => onChange({ newOwner: { ...draft.newOwner, email: event.target.value } })}
          />
          <Input
            label="Teléfono"
            name={`owner-phone-${draft.key}`}
            type="tel"
            value={draft.newOwner.phone}
            onChange={(event) => onChange({ newOwner: { ...draft.newOwner, phone: event.target.value } })}
          />
        </div>
      )}
    </>
  );
}
