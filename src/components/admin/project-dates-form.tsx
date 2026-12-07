"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDataApi } from "@/data/api";
import { remoteSyncMessage } from "@/data/remote";
import { ownerLabel } from "@/lib/project-types";
import { fieldErrors, projectDatesSchema, unitDateWarnings } from "@/lib/schemas";
import type { Project, Unit } from "@/types/domain";

/** La fecha si todas las unidades tienen la misma; si no, vacía (no se propone ninguna). */
function sharedDate(units: Unit[], key: "provisionalDeliveryDate" | "municipalReceptionDate"): string {
  const values = new Set(units.map((unit) => unit[key] ?? ""));
  return values.size === 1 ? [...values][0] : "";
}

/**
 * Fechas de recepción de toda la obra: la recepción provisoria y la final municipal son de la obra,
 * así que se aplican de una vez a todas sus unidades (cada unidad sigue guardando la suya y se puede
 * ajustar después en su ficha). Un campo vacío no cambia esa fecha.
 */
export function ProjectDatesForm({ project, units, onCancel, onSaved }: {
  project: Project;
  units: Unit[];
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const api = useDataApi();
  const [values, setValues] = useState({
    provisionalDeliveryDate: sharedDate(units, "provisionalDeliveryDate"),
    municipalReceptionDate: sharedDate(units, "municipalReceptionDate"),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const warnings = unitDateWarnings({ provisionalDeliveryDate: values.provisionalDeliveryDate || null, municipalReceptionDate: values.municipalReceptionDate || null, deliveryDate: null });
  const differing = (key: keyof typeof values) => values[key] !== "" && units.some((unit) => (unit[key] ?? "") !== values[key]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    const parsed = projectDatesSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const changes = {
        ...(parsed.data.provisionalDeliveryDate ? { provisionalDeliveryDate: parsed.data.provisionalDeliveryDate } : {}),
        ...(parsed.data.municipalReceptionDate ? { municipalReceptionDate: parsed.data.municipalReceptionDate } : {}),
      };
      const count = await api.setProjectUnitDates(project.id, changes);
      onSaved(`Fechas de recepción aplicadas a ${count} ${count === 1 ? "unidad" : "unidades"} de ${project.name}.`);
    } catch (error) {
      setFailure(remoteSyncMessage(error) ?? "No pudimos guardar las fechas. Inténtalo nuevamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <p className="text-sm text-ink">
        Se aplican a las <strong>{units.length} {units.length === 1 ? "unidad" : "unidades"}</strong> de la obra y reemplazan la fecha que tengan. Deja un campo vacío para no cambiar esa fecha.
      </p>
      <div>
        <Input label="Fecha Recepción Provisoria" name="obra-provisional" type="date" value={values.provisionalDeliveryDate} error={errors.provisionalDeliveryDate} onChange={(event) => setValues((current) => ({ ...current, provisionalDeliveryDate: event.target.value }))} />
        {differing("provisionalDeliveryDate") && <p className="mt-1 text-xs text-ink-meta">Hay unidades con otra fecha: quedarán con esta.</p>}
      </div>
      <div>
        <Input label="Fecha Recepción Final Municipal" name="obra-municipal" type="date" value={values.municipalReceptionDate} error={errors.municipalReceptionDate} onChange={(event) => setValues((current) => ({ ...current, municipalReceptionDate: event.target.value }))} />
        {differing("municipalReceptionDate") && <p className="mt-1 text-xs text-ink-meta">Hay unidades con otra fecha: quedarán con esta.</p>}
      </div>
      <p className="text-xs text-ink-meta">La fecha de entrega a {ownerLabel(project.type).toLocaleLowerCase("es")} es de cada unidad y se edita en su ficha.</p>
      {warnings.map((warning) => <p key={warning} className="text-sm text-warning">{warning}</p>)}
      {failure && <p role="alert" className="text-sm text-danger">{failure}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={saving || units.length === 0}>{saving ? "Guardando…" : "Aplicar a todas las unidades"}</Button>
      </div>
    </form>
  );
}
