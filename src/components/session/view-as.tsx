"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { useSession } from "@/data/session-context";
import { useDataContext } from "@/data/store-context";
import { useVisibleState } from "@/data/use-show-examples";
import { unitLabel } from "@/lib/format";
import type { Role } from "@/types/domain";

type ViewOption = "ADMIN" | Exclude<Role, "ADMIN">;

const VIEW_LABEL: Record<ViewOption, string> = {
  ADMIN: "Coordinador",
  ENCARGADO: "Jefe PostVenta",
  SUPERVISOR: "Supervisor",
  GERENTE: "Gerente",
  ADMIN_OBRA: "Administrador de obra",
  PROPIETARIO: "Propietario",
};
const VIEW_HOME: Record<ViewOption, string> = {
  ADMIN: "/admin",
  ENCARGADO: "/encargado",
  SUPERVISOR: "/supervisor",
  GERENTE: "/gerencia",
  ADMIN_OBRA: "/admin-obra",
  PROPIETARIO: "/propietario",
};

/**
 * Selector "Ver como" del Coordinador: navega a la sección de otro perfil y ve solo lo que
 * ese perfil ve. Como propietario, primero elige la unidad (obra → unidad con titular).
 */
export function ViewAsSelect() {
  const router = useRouter();
  const { realUser, viewAs, setViewUnit } = useSession();
  const [pickingUnit, setPickingUnit] = useState(false);
  if (realUser?.role !== "ADMIN") return null;
  const current: ViewOption = viewAs ?? "ADMIN";

  return (
    <>
      <label className="flex items-center gap-2 text-xs font-bold text-ink-secondary">
        <span className="hidden md:inline">Ver como</span>
        <select
          aria-label="Ver como"
          className="h-9 rounded-md border border-line bg-surface px-2 text-sm font-normal text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
          value={current}
          onChange={(event) => {
            const next = event.target.value as ViewOption;
            if (next === "PROPIETARIO") {
              setPickingUnit(true);
              return;
            }
            router.push(VIEW_HOME[next]);
          }}
        >
          {(Object.keys(VIEW_LABEL) as ViewOption[]).map((option) => (
            <option key={option} value={option}>{VIEW_LABEL[option]}</option>
          ))}
        </select>
      </label>
      <Dialog open={pickingUnit} title="Ver como propietario" onClose={() => setPickingUnit(false)}>
        {pickingUnit && (
          <UnitPicker
            onCancel={() => setPickingUnit(false)}
            onPick={(unitId) => {
              setViewUnit(unitId);
              setPickingUnit(false);
              router.push("/propietario");
            }}
          />
        )}
      </Dialog>
    </>
  );
}

function UnitPicker({ onPick, onCancel }: { onPick: (unitId: string) => void; onCancel: () => void }) {
  const { state } = useVisibleState();
  const { viewUnitId } = useSession();
  const owned = state.units.filter((unit) => unit.ownerId !== null && state.users.some((user) => user.id === unit.ownerId && user.active));
  const initialProject = owned.find((unit) => unit.id === viewUnitId)?.projectId ?? "";
  const [projectId, setProjectId] = useState(initialProject);
  const [unitId, setUnitId] = useState(viewUnitId && owned.some((unit) => unit.id === viewUnitId) ? viewUnitId : "");
  const projects = state.projects.filter((project) => owned.some((unit) => unit.projectId === project.id)).toSorted((a, b) => a.name.localeCompare(b.name, "es"));
  const units = owned.filter((unit) => unit.projectId === projectId).toSorted((a, b) => unitLabel(a).localeCompare(unitLabel(b), "es", { numeric: true }));
  const owner = state.users.find((user) => user.id === owned.find((unit) => unit.id === unitId)?.ownerId);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink">Elige la unidad: verás la app como la ve su propietario. Lo que hagas quedará registrado a tu nombre.</p>
      <Select label="Obra" name="ver-como-obra" value={projectId} onChange={(event) => { setProjectId(event.target.value); setUnitId(""); }}>
        <option value="" disabled>Selecciona la obra</option>
        {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
      </Select>
      <Select label="Unidad" name="ver-como-unidad" value={unitId} disabled={!projectId} onChange={(event) => setUnitId(event.target.value)}>
        <option value="" disabled>{projectId ? "Selecciona la unidad" : "Primero elige la obra"}</option>
        {units.map((unit) => <option key={unit.id} value={unit.id}>{unitLabel(unit)}</option>)}
      </Select>
      {owner && <p className="text-sm text-ink-secondary">Titular: {owner.name}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button disabled={!unitId} onClick={() => onPick(unitId)}>Ver como propietario</Button>
      </div>
    </div>
  );
}

/** Aviso fijo mientras el Coordinador ve la app como otro perfil. */
export function ViewAsBanner() {
  const { viewAs, user, viewUnitId } = useSession();
  const { state } = useDataContext();
  if (viewAs === null) return null;
  const unit = state.units.find((item) => item.id === viewUnitId);
  const project = state.projects.find((item) => item.id === unit?.projectId);
  const detail = viewAs === "ENCARGADO"
    ? "Jefe PostVenta de todas las zonas"
    : viewAs === "SUPERVISOR"
      ? "Supervisor de todas las zonas"
    : viewAs === "GERENTE"
      ? "Gerente (solo lectura)"
      : viewAs === "ADMIN_OBRA"
      ? "Administrador de obra de todas las obras"
      : unit && user?.role === "PROPIETARIO" && user.id === unit.ownerId
        ? `Propietario de ${unitLabel(unit)}${project ? ` · ${project.name}` : ""} (${user.name})`
        : "Propietario (elige una unidad en «Ver como»)";
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-t border-accent/20 bg-accent-soft px-4 py-2 text-sm text-ink sm:px-6 lg:px-8">
      <span>
        Estás viendo PostventAXIS como <strong>{detail}</strong>. Lo que hagas queda registrado a tu nombre.
      </span>
      <Link href="/admin" className="font-bold text-accent hover:underline">Volver a Coordinación</Link>
    </div>
  );
}
