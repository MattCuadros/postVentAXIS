"use client";

import Link from "next/link";
import { useState } from "react";
import { ProjectDatesForm } from "@/components/admin/project-dates-form";
import { ProjectRepresentativeCard } from "@/components/admin/project-representative";
import { UnitForm } from "@/components/admin/unit-form";
import { UnitImporter } from "@/components/admin/unit-importer";
import { UnitResponsibles } from "@/components/admin/unit-responsibles";
import { Button, buttonClassName } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { useDataApi } from "@/data/api";
import { remoteSyncMessage } from "@/data/remote";
import { useSession } from "@/data/session-context";
import { useExampleData } from "@/data/use-example-data";
import { useQuery } from "@/data/use-query";
import { formatLongDate, unitLabel } from "@/lib/format";
import { formatCoordinates, mapsUrl } from "@/lib/geo";
import { isClosed } from "@/lib/ticket-status";
import { ownerLabel, PROJECT_TYPE_LABEL, UNIT_TYPE_LABEL } from "@/lib/project-types";
import { ProjectForm } from "@/components/admin/project-form";
import { ProjectReview } from "@/components/admin/project-review";
import { canEditProject } from "@/lib/project-approval";
import { useStaffScope } from "@/data/use-staff-scope";

export function ProjectDetail({ projectId, basePath }: { projectId: string; basePath: "/admin/obras" | "/encargado/obras" }) {
  const { user, realUser } = useSession();
  const { zoneIds } = useStaffScope();
  const [editingProject, setEditingProject] = useState(false);
  const api = useDataApi();
  const { data: projects } = useQuery(api.getProjects);
  const { data: zones } = useQuery(api.getZones);
  const { data: units } = useQuery(api.getUnits);
  const { data: users } = useQuery(api.getUsers);
  const { data: tickets } = useQuery(api.getTickets);
  const [dialog, setDialog] = useState<"add" | "import" | "dates" | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [responsiblesUnitId, setResponsiblesUnitId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { isExampleProject } = useExampleData();
  const [promoting, setPromoting] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);

  if (projects === undefined || user === null) return <ContentSkeleton label="Cargando obra…" />;

  const project = projects.find((item) => item.id === projectId && (!zoneIds || zoneIds.includes(item.zoneId)));
  if (project === undefined) {
    return (
      <div className="mx-auto mt-6 w-full max-w-lg rounded-lg border border-line-soft bg-surface p-6 text-center shadow-card">
        <p className="font-bold text-ink">No encontramos esta obra</p>
        <Link href={basePath} className="mt-3 inline-block text-sm font-bold text-accent hover:underline">Volver a obras</Link>
      </div>
    );
  }

  const zone = zones?.find((item) => item.id === project.zoneId);
  const projectUnits = (units ?? [])
    .filter((unit) => unit.projectId === project.id)
    .toSorted((a, b) => unitLabel(a).localeCompare(unitLabel(b), "es", { numeric: true }));

  return (
    <div className="pb-8">
      <PageHeader
        back={{ href: basePath, label: "Obras" }}
        title={`${project.name} · ${project.code}`}
        subtitle={
          <>
            <p>
              {PROJECT_TYPE_LABEL[project.type]} · {project.address}, {project.commune} · {zone?.name}
            </p>
            <p className="text-xs text-ink-meta">
              Ubicación: {formatCoordinates(project.location)} ·{" "}
              <a href={mapsUrl(project.location)} target="_blank" rel="noopener noreferrer" className="font-bold text-accent hover:underline">
                Ver en el mapa
              </a>
            </p>
          </>
        }
        actions={
          <>
            {(canEditProject(user, project) || realUser?.role === "ADMIN") && <Button variant="secondary" onClick={() => setEditingProject(true)}>Editar obra</Button>}
            <Link href={`${basePath.replace("/obras", "")}/cierre/${project.id}`} className={buttonClassName({ variant: "secondary" })}>Cierre de obra</Link>
            {projectUnits.length > 0 && <Button variant="secondary" onClick={() => setDialog("dates")}>Fechas de la obra</Button>}
            <Button variant="secondary" onClick={() => setDialog("import")}>Importar unidades (CSV)</Button>
            <Button onClick={() => setDialog("add")}>Agregar unidad</Button>
          </>
        }
      />

      {notice && <Notice tone="success" className="mt-5" onDismiss={() => setNotice(null)}>{notice}</Notice>}

      <ProjectReview project={project} onEdit={() => setEditingProject(true)} onDone={setNotice} />

      {user.role === "ADMIN" && isExampleProject(project.id) && (
        <section aria-label="Obra solo en este navegador" className="mt-5 rounded-lg border border-line-soft bg-surface p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-2xl">
              <p className="font-bold text-ink">Esta obra está solo en este navegador</p>
              <p className="mt-1 text-sm text-ink-secondary">
                Por eso aparece como Ejemplo y no la ven los Jefes PostVenta ni suma en estadísticas. Pásala a datos reales para guardarla en el servidor con sus unidades, propietarios, responsables y requerimientos.
              </p>
            </div>
            <Button
              disabled={promoting}
              onClick={async () => {
                if (!window.confirm(`¿Pasar ${project.name} a datos reales? Se guardan en el servidor la obra, sus ${projectUnits.length} unidades y sus propietarios, y la verán los Jefes PostVenta de ${zone?.name ?? "la zona"}.`)) return;
                setPromoting(true);
                setPromoteError(null);
                try {
                  const summary = await api.promoteProject(project.id);
                  setNotice(
                    `${project.name} ya es una obra real: ${summary.units} ${summary.units === 1 ? "unidad" : "unidades"}, ${summary.owners} ${summary.owners === 1 ? "propietario" : "propietarios"}` +
                      (summary.responsibles > 0 ? `, ${summary.responsibles} ${summary.responsibles === 1 ? "responsable" : "responsables"}` : "") +
                      (summary.tickets > 0 ? ` y ${summary.tickets} ${summary.tickets === 1 ? "requerimiento" : "requerimientos"}` : "") +
                      "." +
                      (summary.skippedTickets > 0 ? ` ${summary.skippedTickets} ${summary.skippedTickets === 1 ? "requerimiento quedó" : "requerimientos quedaron"} solo en este navegador porque usan personal o equipos de ejemplo.` : ""),
                  );
                } catch (error) {
                  setPromoteError(
                    error instanceof Error && error.message.includes("sin sesión real")
                      ? "Para pasarla a datos reales, ingresa con tu cuenta (Google o correo y contraseña), no desde la pantalla de pruebas."
                      : remoteSyncMessage(error) ?? "No pudimos pasar la obra a datos reales. Inténtalo nuevamente.",
                  );
                } finally {
                  setPromoting(false);
                }
              }}
            >
              {promoting ? "Guardando en el servidor…" : "Pasar a datos reales"}
            </Button>
          </div>
          {promoteError && <p role="alert" className="mt-3 text-sm text-danger">{promoteError}</p>}
        </section>
      )}

      <ProjectRepresentativeCard project={project} canEdit={user.role === "ADMIN"} onSaved={setNotice} />

      {projectUnits.length === 0 ? (
        <div className="mt-6 rounded-lg border border-line-soft bg-surface p-8 text-center shadow-card">
          <p className="font-bold text-ink">Esta obra aún no tiene unidades</p>
          <p className="mt-1 text-sm text-ink-secondary">Agrega cada unidad con su {ownerLabel(project.type).toLocaleLowerCase("es")} para que pueda ingresar requerimientos.</p>
          <p className="mt-1 text-sm text-ink-secondary">Si son muchas, usa <strong className="text-ink">Importar unidades (CSV)</strong> con la plantilla.</p>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-line-soft bg-surface px-6 py-2 shadow-card">
          <table className="w-full min-w-[72rem] text-left text-sm">
            <thead>
              <tr className="border-b border-line-soft">
                <th scope="col" className="py-4 pr-4 font-bold text-ink">Unidad</th>
                <th scope="col" className="py-4 pr-4 font-bold text-ink">Tipo</th>
                <th scope="col" className="py-4 pr-4 font-bold text-ink">{ownerLabel(project.type)}</th>
                <th scope="col" className="py-4 pr-4 font-bold text-ink">Fecha Recepción Provisoria</th>
                <th scope="col" className="py-4 pr-4 font-bold text-ink">Fecha Recepción Final Municipal</th>
                <th scope="col" className="py-4 pr-4 font-bold text-ink">Fecha entrega a {ownerLabel(project.type).toLocaleLowerCase("es")}</th>
                <th scope="col" className="py-4 pr-4 text-right font-bold text-ink">Requerimientos abiertos</th>
                <th scope="col" className="py-4 text-right font-bold text-ink">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {projectUnits.map((unit) => {
                const owner = users?.find((user) => user.id === unit.ownerId);
                const open = tickets?.filter((ticket) => ticket.unitId === unit.id && !isClosed(ticket.status)).length ?? 0;
                return (
                  <tr key={unit.id} className="border-b border-line-soft last:border-b-0">
                    <td className="py-4 pr-4 font-bold text-ink">{unitLabel(unit)}{unit.address && <span className="block text-xs font-normal text-ink-secondary">{unit.address}</span>}</td>
                    <td className="py-4 pr-4 text-ink">{UNIT_TYPE_LABEL[unit.type]}{unit.floor === null ? "" : ` · piso ${unit.floor}`}</td>
                    <td className="py-4 pr-4 text-ink">
                      {owner ? <>{owner.name}<span className="block text-xs text-ink-meta">{owner.email}</span></> : <span className="text-ink-meta">Sin {ownerLabel(project.type).toLocaleLowerCase("es")}</span>}
                    </td>
                    {[unit.provisionalDeliveryDate, unit.municipalReceptionDate, unit.deliveryDate].map((date, index) => <td key={index} className={`py-4 pr-4 ${date ? "text-ink" : "text-ink-meta"}`}><span className="sm:hidden block text-xs font-bold text-ink-secondary">{["Fecha Recepción Provisoria", "Fecha Recepción Final Municipal", `Fecha entrega a ${ownerLabel(project.type).toLocaleLowerCase("es")}`][index]}</span>{date ? formatLongDate(date) : "Pendiente"}</td>)}
                    <td className="py-4 pr-4 text-right tabular-nums text-ink">{open}</td>
                    <td className="py-4 text-right">
                      <button type="button" className="text-sm font-bold text-accent hover:underline" onClick={() => setEditingUnitId(unit.id)}>
                        Editar
                      </button>
                      <button type="button" className="ml-3 text-sm font-bold text-accent hover:underline" onClick={() => setResponsiblesUnitId(unit.id)}>
                        Responsables
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={dialog === "add"} title="Agregar unidad" onClose={() => setDialog(null)}>
        {dialog === "add" && (
          <UnitForm
            projectId={project.id}
            onCancel={() => setDialog(null)}
            onCreated={(unit) => {
              setDialog(null);
              setNotice(`${unitLabel(unit)} agregada a ${project.name}.`);
            }}
          />
        )}
      </Dialog>

      <Dialog open={editingUnitId !== null} title="Editar unidad" onClose={() => setEditingUnitId(null)}>
        {editingUnitId !== null && (() => {
          const editing = projectUnits.find((item) => item.id === editingUnitId);
          return editing ? (
            <UnitForm
              projectId={project.id}
              unit={editing}
              onCancel={() => setEditingUnitId(null)}
              onCreated={(saved) => {
                setEditingUnitId(null);
                setNotice(`${unitLabel(saved)} actualizada.`);
              }}
            />
          ) : null;
        })()}
      </Dialog>

      <Dialog open={editingProject} title={`Editar obra · ${project.name}`} onClose={() => setEditingProject(false)}>
        {editingProject && (
          <ProjectForm
            project={project}
            onCancel={() => setEditingProject(false)}
            onCreated={(saved) => {
              setEditingProject(false);
              setNotice(saved.approvalStatus === "PENDIENTE" && realUser?.role !== "ADMIN"
                ? `Obra "${saved.name}" actualizada y enviada de nuevo a validación del Coordinador.`
                : `Obra "${saved.name}" actualizada.`);
            }}
          />
        )}
      </Dialog>

      <Dialog open={responsiblesUnitId !== null} title="Responsables" onClose={() => setResponsiblesUnitId(null)}>
        {responsiblesUnitId !== null && (() => {
          const target = projectUnits.find((item) => item.id === responsiblesUnitId);
          return target ? <UnitResponsibles unit={target} actingUser={user} /> : null;
        })()}
      </Dialog>

      <Dialog open={dialog === "dates"} title={`Fechas de recepción · ${project.name}`} onClose={() => setDialog(null)}>
        {dialog === "dates" && (
          <ProjectDatesForm
            project={project}
            units={projectUnits}
            onCancel={() => setDialog(null)}
            onSaved={(message) => {
              setDialog(null);
              setNotice(message);
            }}
          />
        )}
      </Dialog>

      <Dialog open={dialog === "import"} title={`Importar unidades · ${project.name}`} onClose={() => setDialog(null)}>
        {dialog === "import" && (
          <UnitImporter
            project={project}
            onCancel={() => setDialog(null)}
            onDone={({ created, assigned, withoutOwner, newOwners, skipped }) => {
              setDialog(null);
              const imported = created + assigned;
              setNotice(
                `${imported} ${imported === 1 ? "unidad procesada" : "unidades procesadas"}` +
                  (assigned > 0 ? ` (${assigned} ${assigned === 1 ? "asignación a unidad existente" : "asignaciones a unidades existentes"})` : "") +
                  (newOwners > 0 ? ` · ${newOwners} ${ownerLabel(project.type).toLocaleLowerCase("es")} ${newOwners === 1 ? "creado" : "creados"}` : "") +
                  (withoutOwner > 0 ? ` · ${withoutOwner} sin ${ownerLabel(project.type).toLocaleLowerCase("es")} (se pueden completar reimportando el mismo archivo)` : "") +
                  (skipped > 0 ? `. ${skipped} ${skipped === 1 ? "fila con errores no se importó" : "filas con errores no se importaron"}.` : "."),
              );
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
