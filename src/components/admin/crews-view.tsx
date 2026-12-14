"use client";

import { PageHeader } from "@/components/ui/page-header";
import { ContentSkeleton } from "@/components/ui/skeleton";
import { useDataApi } from "@/data/api";
import { useSession } from "@/data/session-context";
import { useQuery } from "@/data/use-query";
import { isClosed } from "@/lib/ticket-status";
import type { Ticket, WorkCrew, WorkCrewType } from "@/types/domain";

const CREW_TYPE_LABEL: Record<WorkCrewType, string> = {
  INTERNO: "Cuadrilla interna",
  SUBCONTRATO: "Subcontrato",
};

/** Equipos de trabajo de las zonas de quien ingresó (Jefe PostVenta o Supervisor), solo consulta. */
export function CrewsView() {
  const { user } = useSession();
  const api = useDataApi();
  const { data: crews } = useQuery(api.getCrews);
  const { data: zones } = useQuery(api.getZones);
  const { data: projects } = useQuery(api.getProjects);
  const { data: tickets } = useQuery(api.getTickets);

  if (!crews || !zones || !projects || !tickets) {
    return <ContentSkeleton label="Cargando equipos…" />;
  }

  return (
    <div className="pb-8">
      <PageHeader
        title="Equipos de trabajo"
        subtitle="Cuadrillas y subcontratos disponibles en tus zonas, organizados por obra."
      />

      {zones
        .filter((zone) => user?.zoneIds.includes(zone.id))
        .map((zone) => {
          const zoneProjects = projects.filter((project) => project.zoneId === zone.id);
          const unassigned = crews.filter(
            (crew) => crew.zoneId === zone.id && crew.projectIds.length === 0,
          );

          return (
            <section key={zone.id} className="mt-6">
              <h2 className="text-base">{zone.name}</h2>
              {zoneProjects.map((project) => (
                <div key={project.id} className="mt-4">
                  <h3 className="text-sm font-bold text-ink">
                    {project.name} · {project.code}
                  </h3>
                  <CrewCards
                    crews={crews.filter((crew) => crew.projectIds.includes(project.id))}
                    tickets={tickets}
                  />
                </div>
              ))}
              <div className="mt-4">
                <h3 className="text-sm font-bold text-ink">Sin obra asignada</h3>
                <CrewCards
                  crews={unassigned}
                  tickets={tickets}
                  empty="No hay equipos sin obra asignada en esta zona."
                />
              </div>
            </section>
          );
        })}
    </div>
  );
}

function CrewCards({
  crews,
  tickets,
  empty = "Sin equipos asignados a esta obra.",
}: {
  crews: WorkCrew[];
  tickets: Ticket[];
  empty?: string;
}) {
  if (crews.length === 0) {
    return <p className="mt-2 text-sm text-ink-secondary">{empty}</p>;
  }

  return (
    <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {crews.map((crew) => {
        const active = tickets.filter(
          (ticket) => ticket.crewId === crew.id && !isClosed(ticket.status),
        ).length;

        return (
          <li key={crew.id} className="rounded-lg border border-line-soft bg-surface p-4 shadow-card">
            <p className="font-bold text-ink">{crew.name}</p>
            <p className="text-xs text-ink-secondary">{CREW_TYPE_LABEL[crew.type]}</p>
            {crew.type === "SUBCONTRATO" && (
              <p className="mt-1 text-sm text-ink">
                <span className="font-bold">Especialidad:</span>{" "}
                {crew.specialty ? crew.specialty : <span className="text-ink-meta">Sin especialidad registrada</span>}
              </p>
            )}
            <p className="mt-2 text-sm text-ink">{crew.contactName}</p>
            <a
              href={"tel:" + crew.phone.replace(/\s/g, "")}
              className="text-sm text-accent hover:underline"
            >
              {crew.phone}
            </a>
            <p className="mt-2 text-xs text-ink-meta">
              {active} {active === 1 ? "requerimiento activo" : "requerimientos activos"}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
