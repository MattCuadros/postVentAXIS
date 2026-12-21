"use client";

import Link from "next/link";
import { useState } from "react";
import { ProjectForm } from "@/components/admin/project-form";
import { ProjectTemplateImporter } from "@/components/admin/project-template-importer";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { useDataApi } from "@/data/api";
import { useQuery } from "@/data/use-query";
import { mapsUrl } from "@/lib/geo";
import { isClosed } from "@/lib/ticket-status";
import { PROJECT_TYPE_LABEL, PROJECT_TYPES } from "@/lib/project-types";
import { Select } from "@/components/ui/select";
import { ExampleBadge } from "@/components/ui/example-badge";
import { useExampleData } from "@/data/use-example-data";
import { useSession } from "@/data/session-context";
import { useStaffScope } from "@/data/use-staff-scope";
import { APPROVAL_LABEL } from "@/lib/project-approval";
import { cn } from "@/lib/cn";

/**
 * Obras y unidades: el Coordinador ve todas y valida las que crean los Jefes PostVenta; el Jefe
 * PostVenta ve las de sus zonas y crea obras que quedan por validar (`basePath` = su sección).
 */
export function ProjectsView({ basePath }: { basePath: "/admin/obras" | "/encargado/obras" }) {
  const { isExampleProject } = useExampleData();
  const api = useDataApi();
  const { realUser } = useSession();
  const { zoneIds } = useStaffScope();
  const reviewer = realUser?.role === "ADMIN";
  const { data: allProjects } = useQuery(api.getProjects);
  const projects = allProjects
    ?.filter((project) => !zoneIds || zoneIds.includes(project.zoneId))
    // Por validar primero (las rechazadas después), luego el resto.
    .toSorted((a, b) => (a.approvalStatus === "PENDIENTE" ? 0 : a.approvalStatus ? 1 : 2) - (b.approvalStatus === "PENDIENTE" ? 0 : b.approvalStatus ? 1 : 2));
  const toReview = projects?.filter((project) => project.approvalStatus === "PENDIENTE").length ?? 0;
  const { data: zones } = useQuery(api.getZones);
  const { data: units } = useQuery(api.getUnits);
  const { data: tickets } = useQuery(api.getTickets);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState("");
  // Zonas marcadas; ninguna marcada = todas.
  const [zoneFilter, setZoneFilter] = useState<string[]>([]);
  const zoneOptions = zones?.filter((zone) => projects?.some((project) => project.zoneId === zone.id)) ?? [];
  const toggleZone = (zoneId: string, checked: boolean) =>
    setZoneFilter((current) => (checked ? [...current, zoneId] : current.filter((id) => id !== zoneId)));

  const rows = projects?.filter((project) => (!typeFilter || project.type === typeFilter) && (zoneFilter.length === 0 || zoneFilter.includes(project.zoneId))).map((project) => {
    const projectUnits = units?.filter((unit) => unit.projectId === project.id) ?? [];
    const unitIds = new Set(projectUnits.map((unit) => unit.id));
    return {
      project,
      zone: zones?.find((zone) => zone.id === project.zoneId)?.name ?? "—",
      // Unidades privadas (deptos, casas, locales…) aparte de espacios comunes y bodegas.
      units: projectUnits.filter((unit) => unit.type !== "ESPACIO_COMUN" && unit.type !== "BODEGA").length,
      commonAreas: projectUnits.filter((unit) => unit.type === "ESPACIO_COMUN").length,
      storage: projectUnits.filter((unit) => unit.type === "BODEGA").length,
      open: tickets?.filter((ticket) => unitIds.has(ticket.unitId) && !isClosed(ticket.status)).length ?? 0,
    };
  });

  return (
    <div className="pb-8">
      <PageHeader
        title="Obras y unidades"
        subtitle={reviewer
          ? "Obras de edificación con su ubicación, y las viviendas de cada una. Las que crean los Jefes PostVenta esperan tu validación."
          : "Obras de tus zonas con sus unidades. Las obras que creas quedan pendientes de validación del Coordinador: mientras tanto puedes cargarles unidades, pero no reciben requerimientos."}
        actions={<><Button variant="secondary" onClick={() => setImporting(true)}>Cargar obra desde plantilla</Button><Button onClick={() => setCreating(true)}>Nueva obra</Button></>}
      />

      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-8">
        <div className="w-full max-w-sm"><Select label="Tipo de obra" name="project-type-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="">Todos los tipos</option>{PROJECT_TYPES.map((type) => <option key={type} value={type}>{PROJECT_TYPE_LABEL[type]}</option>)}</Select></div>
        {zoneOptions.length > 1 && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-bold text-ink">Zona</legend>
            <div className="flex min-h-10 flex-wrap items-center gap-x-5 gap-y-2">
              {zoneOptions.map((zone) => (
                <label key={zone.id} className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                  <input type="checkbox" className="h-4 w-4 accent-accent" checked={zoneFilter.includes(zone.id)} onChange={(event) => toggleZone(zone.id, event.target.checked)} />
                  {zone.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>

      {notice && <Notice tone="success" className="mt-5" onDismiss={() => setNotice(null)}>{notice}</Notice>}

      {reviewer && toReview > 0 && (
        <Notice tone="warning" className="mt-5">
          {toReview === 1 ? "Hay 1 obra pendiente de tu validación" : `Hay ${toReview} obras pendientes de tu validación`}: ábrela para revisar sus datos, corregirlos si hace falta, y aprobarla o rechazarla.
        </Notice>
      )}

      {rows === undefined ? (
        <ContentSkeleton label="Cargando obras…" />
      ) : rows.length === 0 && (typeFilter || zoneFilter.length > 0) ? (
        <p className="mt-6 text-sm text-ink-muted">No hay obras con estos filtros.</p>
      ) : (
        <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ project, zone, units: unitCount, commonAreas, storage, open }) => (
            <li key={project.id} className="flex flex-col rounded-lg border border-line-soft bg-surface p-5 shadow-card transition duration-150 ease-axis-out hover:shadow-raised">
              <Link href={`${basePath}/${project.id}`} className="text-lg font-bold text-accent hover:underline">
                {project.name} · {project.code}
              </Link>
              {project.approvalStatus && (
                <span className={cn("mt-1 self-start rounded-sm px-2 py-0.5 text-xs font-bold", project.approvalStatus === "PENDIENTE" ? "bg-warning/10 text-warning" : "bg-danger/10 text-danger")}>
                  {APPROVAL_LABEL[project.approvalStatus]}
                </span>
              )}
              {isExampleProject(project.id) && <ExampleBadge className="self-start" />}
              <p className="text-sm font-bold text-ink-secondary">{PROJECT_TYPE_LABEL[project.type]}</p>
              <p className="text-sm text-ink-secondary">{project.address}, {project.commune}</p>
              <p className="text-sm text-ink-secondary">{zone}</p>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <p><span className="font-bold text-ink">{unitCount}</span> <span className="text-ink-secondary">{unitCount === 1 ? "unidad" : "unidades"}</span></p>
                {commonAreas > 0 && <p><span className="font-bold text-ink">{commonAreas}</span> <span className="text-ink-secondary">{commonAreas === 1 ? "espacio común" : "espacios comunes"}</span></p>}
                {storage > 0 && <p><span className="font-bold text-ink">{storage}</span> <span className="text-ink-secondary">{storage === 1 ? "bodega" : "bodegas"}</span></p>}
                <p><span className="font-bold text-ink">{open}</span> <span className="text-ink-secondary">{open === 1 ? "abierto" : "abiertos"}</span></p>
              </div>
              <div className="mt-4 flex gap-4 border-t border-line-soft pt-4 text-sm font-bold">
                <Link href={`${basePath}/${project.id}`} className="text-accent hover:underline">Ver unidades</Link>
                <a href={mapsUrl(project.location)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Ver en el mapa</a>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={importing} title="Cargar obra desde plantilla" onClose={() => setImporting(false)}>
        {importing && (
          <ProjectTemplateImporter
            onCancel={() => setImporting(false)}
            onDone={({ project, units, skipped, newOwners }) => {
              setImporting(false);
              setNotice(`Obra "${project.name}" creada con ${units} ${units === 1 ? "unidad" : "unidades"}${newOwners > 0 ? ` y ${newOwners} ${newOwners === 1 ? "propietario nuevo" : "propietarios nuevos"}` : ""}.${skipped > 0 ? ` ${skipped} ${skipped === 1 ? "fila con errores quedó" : "filas con errores quedaron"} fuera: agrégalas desde la obra.` : ""}${project.approvalStatus ? " Quedó pendiente de validación del Coordinador." : ""}`);
            }}
          />
        )}
      </Dialog>

      <Dialog open={creating} title="Nueva obra" onClose={() => setCreating(false)}>
        {creating && (
          <ProjectForm
            onCancel={() => setCreating(false)}
            onCreated={(project) => {
              setCreating(false);
              setNotice(project.approvalStatus
                ? `Obra "${project.name}" enviada a validación del Coordinador. Ya puedes agregarle sus unidades.`
                : `Obra "${project.name}" creada. Ahora agrégale sus unidades.`);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
