"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useDataApi } from "@/data/api";
import { useQuery } from "@/data/use-query";
import { fieldErrors, unitDateWarnings, unitSchema } from "@/lib/schemas";
import { allowedUnitTypes, UNIT_TYPE_LABEL, unitFields, unitHasAddress } from "@/lib/project-types";
import { ownerLabel } from "@/lib/project-types";
import type { Unit, UnitType } from "@/types/domain";
import { remoteSyncMessage } from "@/data/remote";

interface UnitFormProps {
  projectId: string;
  /** En modo edición, se precarga con esta unidad y se guarda con updateUnit en vez de crear. */
  unit?: Unit;
  onCreated: (unit: Unit) => void;
  onCancel: () => void;
}

/** Alta o edición de una vivienda dentro de una obra. El propietario es opcional: se puede completar después. */
export function UnitForm({ projectId, unit, onCreated, onCancel }: UnitFormProps) {
  const api = useDataApi();
  const { data: users } = useQuery(api.getUsers);
  const { data: projects } = useQuery(api.getProjects);
  const project = projects?.find((item) => item.id === projectId);
  const permittedTypes = project ? allowedUnitTypes(project.type) : ["DEPARTAMENTO", "CASA"] as UnitType[];
  const owners = users?.filter((user) => user.role === "PROPIETARIO" && user.active) ?? [];

  const [values, setValues] = useState({
    type: unit?.type ?? permittedTypes[0],
    tower: unit?.tower ?? "",
    floor: unit?.floor?.toString() ?? "",
    number: unit?.number ?? "",
    ownerId: unit?.ownerId ?? "",
    provisionalDeliveryDate: unit?.provisionalDeliveryDate ?? "",
    municipalReceptionDate: unit?.municipalReceptionDate ?? "",
    deliveryDate: unit?.deliveryDate ?? "",
    address: unit?.address ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const selectedType = permittedTypes.includes(values.type) ? values.type : permittedTypes[0];
  const dateWarnings = unitDateWarnings({ provisionalDeliveryDate: values.provisionalDeliveryDate || null, municipalReceptionDate: values.municipalReceptionDate || null, deliveryDate: values.deliveryDate || null });

  function set<K extends keyof typeof values>(key: K, value: (typeof values)[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  }

  async function handleSubmit() {
    const result = unitSchema.safeParse({ ...values, type: selectedType, ownerId: selectedType === "ESPACIO_COMUN" ? "" : values.ownerId });
    if (!result.success) {
      setErrors(fieldErrors(result.error));
      return;
    }
    const fieldsForType = unitFields(result.data.type);
    const fields = {
      type: result.data.type,
      tower: !fieldsForType.tower || result.data.tower === "" ? null : result.data.tower,
      floor: !fieldsForType.floor || result.data.floor === "" ? null : Number(result.data.floor),
      number: result.data.number,
      ownerId: result.data.ownerId || null,
      provisionalDeliveryDate: result.data.provisionalDeliveryDate || null,
      municipalReceptionDate: result.data.municipalReceptionDate || null,
      deliveryDate: result.data.deliveryDate || null,
      address: unitHasAddress(result.data.type) ? result.data.address || null : null,
    };
    setSaving(true);
    try {
      const saved = unit ? await api.updateUnit(unit.id, fields) : await api.createUnit({ projectId, ...fields });
      onCreated(saved);
    } catch (error) {
      setErrors({ number: remoteSyncMessage(error) ?? "No pudimos guardar la unidad. Inténtalo nuevamente." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {permittedTypes.length > 1 ? (
        <Select label="Tipo" name="unit-type" value={selectedType} onChange={(event) => set("type", event.target.value as UnitType)}>
          {permittedTypes.map((type) => <option key={type} value={type}>{UNIT_TYPE_LABEL[type]}</option>)}
        </Select>
      ) : <p className="text-sm font-bold text-ink-secondary">Tipo: {UNIT_TYPE_LABEL[selectedType]}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        {unitFields(selectedType).tower && <Input label="Torre" name="unit-tower" placeholder="A" value={values.tower} error={errors.tower} onChange={(event) => set("tower", event.target.value)} />}
        {unitFields(selectedType).floor && <Input label="Piso" name="unit-floor" inputMode="numeric" value={values.floor} error={errors.floor} onChange={(event) => set("floor", event.target.value)} />}
        <Input label={selectedType === "ESPACIO_COMUN" ? "Lugar específico" : unitFields(selectedType).freeText ? "Nombre" : "Número"} name="unit-number" placeholder={selectedType === "ESPACIO_COMUN" ? "Quincho junto a la piscina" : undefined} value={values.number} error={errors.number} onChange={(event) => set("number", event.target.value)} />
      </div>
      {unitHasAddress(selectedType) && (
        <div>
          <Input label="Dirección propia" name="unit-address" placeholder="Los Aromos 1450" value={values.address} error={errors.address} onChange={(event) => set("address", event.target.value)} />
          <p className="mt-1 text-xs text-ink-meta">Opcional. Calle y número municipal, si es distinta de la dirección de la obra.</p>
        </div>
      )}
      {selectedType === "ESPACIO_COMUN" ? (
        <p className="text-sm text-ink-secondary">Un espacio común no tiene {project ? ownerLabel(project.type).toLocaleLowerCase("es") : "propietario"}: lo gestiona solo el administrador del recinto o presidente del comité de la obra, que es quien ingresa y firma sus requerimientos. Torre y piso son opcionales.</p>
      ) : (<>
      <Select label={project ? ownerLabel(project.type) : "Propietario / Administrador"} name="unit-owner" value={values.ownerId} error={errors.ownerId} onChange={(event) => set("ownerId", event.target.value)}>
        <option value="">Sin {project ? ownerLabel(project.type).toLocaleLowerCase("es") : "propietario / administrador"} (se completa después)</option>
        {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name} · {owner.email}</option>)}
      </Select>
      <p className="-mt-2 text-xs text-ink-meta">¿No aparece? Créalo primero en Usuarios.</p>
      </>)}
      <div className="grid gap-4 sm:grid-cols-3">
        <div><Input label="Fecha Recepción Provisoria" name="unit-provisional" type="date" value={values.provisionalDeliveryDate} error={errors.provisionalDeliveryDate} onChange={(event) => set("provisionalDeliveryDate", event.target.value)} /><p className="mt-1 text-xs text-ink-meta">Déjala vacía si aún no ocurre.</p></div>
        <div><Input label="Fecha Recepción Final Municipal" name="unit-municipal" type="date" value={values.municipalReceptionDate} error={errors.municipalReceptionDate} onChange={(event) => set("municipalReceptionDate", event.target.value)} /><p className="mt-1 text-xs text-ink-meta">Déjala vacía si aún no ocurre.</p></div>
        <div><Input label={`Fecha entrega a ${project ? ownerLabel(project.type).toLocaleLowerCase("es") : "propietario/administrador"}`} name="unit-delivery" type="date" value={values.deliveryDate} error={errors.deliveryDate} onChange={(event) => set("deliveryDate", event.target.value)} /><p className="mt-1 text-xs text-ink-meta">Déjala vacía si aún no ocurre.</p></div>
      </div>
      {dateWarnings.map((warning) => <p key={warning} className="text-sm text-warning">{warning}</p>)}

      <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={saving} onClick={onCancel}>Cancelar</Button>
        <Button disabled={saving || !project} onClick={handleSubmit}>{saving ? "Guardando…" : unit ? "Guardar cambios" : "Agregar unidad"}</Button>
      </div>
    </div>
  );
}
