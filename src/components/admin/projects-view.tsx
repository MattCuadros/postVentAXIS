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

  const rows = projects?.filter((project) => !typeFilter || project.type === typeFilter).map((project) => {
    const projectUnits = units?.filter((unit) => unit.projectId === project.id) ?? [];
    const unitIds = new Set(projectUnits.map((unit) => unit.id));
    return {
      project,
      zone: zones?.find((zone) => zone.id === project.zoneId)?.name ?? "—",
      units: projectUnits.length,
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

      <div className="mt-5 max-w-sm"><Select label="Tipo de obra" name="project-type-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="">Todos los tipos</option>{PROJECT_TYPES.map((type) => <option key={type} value={type}>{PROJECT_TYPE_LABEL[type]}</option>)}</Select></div>

      {notice && <Notice tone="success" className="mt-5" onDismiss={() => setNotice(null)}>{notice}</Notice>}

      {reviewer && toReview > 0 && (
        <Notice tone="warning" className="mt-5">
          {toReview === 1 ? "Hay 1 obra pendiente de tu validación" : `Hay ${toReview} obras pendientes de tu validación`}: ábrela para revisar sus datos, corregirlos si hace falta, y aprobarla o rechazarla.
        </Notice>
      )}

      {rows === undefined ? (
        <ContentSkeleton label="Cargando obras…" />
      ) : (
        <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ project, zone, units: unitCount, open }) => (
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
              <div className="mt-4 flex gap-6 text-sm">
                <p><span className="font-bold text-ink">{unitCount}</span> <span className="text-ink-secondary">{unitCount === 1 ? "unidad" : "unidades"}</span></p>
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
