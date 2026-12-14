"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { CategoryBars } from "@/components/admin/category-bars";
import { StatTile } from "@/components/admin/stat-tile";
import { ZoneChart } from "@/components/admin/zone-chart";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataApi } from "@/data/api";
import { useQuery } from "@/data/use-query";
import { exportTicketsToExcel } from "@/lib/export-tickets";
import { inboxQuery, localDay, type InboxFilters } from "@/lib/inbox-filters";
import { computeIndicators, PERIOD_LABEL, periodStart, type CountRow, type Period } from "@/lib/metrics";
import { PROJECT_TYPES, PROJECT_TYPE_LABEL } from "@/lib/project-types";
import { ExampleToggle } from "@/components/ui/example-badge";
import { useIncludeExamples } from "@/data/use-include-examples";
import { useExampleData } from "@/data/use-example-data";

const PERIODS: Period[] = ["MES", "TRIMESTRE", "TODO"];
const oneDecimal = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Indicadores generales (todas las zonas). `requirementsPath` es la bandeja de la sección que los muestra. */
export function IndicatorsView({ requirementsPath }: { requirementsPath: string }) {
  const { ticketsForStats } = useExampleData();
  const api = useDataApi();
  const { data: tickets } = useQuery(api.getTickets);
  const { data: history } = useQuery(api.getStatusHistory);
  const { data: units } = useQuery(api.getUnits);
  const { data: projects } = useQuery(api.getProjects);
  const { data: zones } = useQuery(api.getZones);
  const { data: categories } = useQuery(api.getCategories);
  const { data: users } = useQuery(api.getUsers);
  const { data: crews } = useQuery(api.getCrews);

  const [period, setPeriod] = useState<Period>("MES");
  const [projectType, setProjectType] = useState("");
  const [exporting, setExporting] = useState(false);
  const [includeExamples, setIncludeExamples] = useIncludeExamples();
  const router = useRouter();

  /** Detalle en Requerimientos con los mismos filtros que el indicador (período, tipo de obra, ejemplos). */
  const detailHref = (extra: Partial<InboxFilters>, sincePeriod = true) => {
    const start = periodStart(period);
    return `${requirementsPath}${inboxQuery({
      status: "TODOS",
      from: sincePeriod && start ? localDay(start) : "",
      projectType,
      hideExamples: !includeExamples,
      ...extra,
    })}`;
  };

  const indicators = useMemo(() => {
    if (!tickets || !history || !units || !projects || !zones || !categories) return undefined;
    const projectIds = new Set(projects.filter((project) => !projectType || project.type === projectType).map((project) => project.id));
    const unitIds = new Set(units.filter((unit) => projectIds.has(unit.projectId)).map((unit) => unit.id));
    return computeIndicators(period, { tickets: ticketsForStats(tickets, includeExamples).filter((ticket) => unitIds.has(ticket.unitId)), history, units, projects, zones, categories });
  }, [ticketsForStats, period, projectType, includeExamples, tickets, history, units, projects, zones, categories]);

  const periodCaption = period === "MES"
    ? new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric" }).format(new Date())
    : PERIOD_LABEL[period];

  async function handleExport() {
    if (!tickets || !units || !projects || !zones || !categories || !users || !crews) return;
    setExporting(true);
    try {
      await exportTicketsToExcel({ tickets, units, projects, zones, categories, users, crews });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="pb-8">
      <PageHeader
        title="Indicadores"
        subtitle={periodCaption.charAt(0).toUpperCase() + periodCaption.slice(1)}
        actions={
          <>
            <div className="w-44">
              <Select label="Período" name="period" value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
                {PERIODS.map((item) => <option key={item} value={item}>{PERIOD_LABEL[item]}</option>)}
              </Select>
            </div>
            <div className="w-52">
              <Select label="Tipo de obra" name="project-type" value={projectType} onChange={(event) => setProjectType(event.target.value)}>
                <option value="">Todos los tipos</option>
                {PROJECT_TYPES.map((type) => <option key={type} value={type}>{PROJECT_TYPE_LABEL[type]}</option>)}
              </Select>
            </div>
            <ExampleToggle className="h-10" checked={includeExamples} onChange={setIncludeExamples} />
            <Button variant="secondary" disabled={exporting || !tickets} onClick={handleExport}>
              {exporting ? "Exportando…" : "Exportar a Excel"}
            </Button>
          </>
        }
      />

      {indicators === undefined ? (
        <div role="status" aria-label="Calculando indicadores…">
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="rounded-lg border border-line-soft bg-surface p-6 shadow-card">
                <Skeleton className="h-1 w-12" />
                <Skeleton className="mt-4 h-9 w-20" />
                <Skeleton className="mt-2 h-4 w-32" />
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Skeleton className="h-80 rounded-lg" />
            <Skeleton className="h-80 rounded-lg" />
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Resumen" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label={period === "MES" ? "Ingresados este mes" : `Ingresados · ${PERIOD_LABEL[period].toLowerCase()}`} value={String(indicators.created)} onSelect={() => router.push(detailHref({}))} />
            <StatTile label="Abiertos ahora" value={String(indicators.open)} onSelect={() => router.push(detailHref({ status: "ABIERTOS" }, false))} />
            <StatTile label="Esperando conformidad de Propietario / Administrador" value={String(indicators.awaitingOwner)} tone="action" onSelect={() => router.push(detailHref({ status: "EN_RECEPCION" }, false))} />
            <StatTile label="Casos especiales" value={String(indicators.specialCases)} onSelect={() => router.push(detailHref({ status: "CASOS_ESPECIALES" }, false))} />
            <StatTile
              label="Días promedio de cierre"
              value={indicators.avgDaysToClose === null ? "—" : oneDecimal.format(indicators.avgDaysToClose)}
            />
          </section>

          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <ChartCard title="Requerimientos por zona" rows={indicators.byZone} empty={indicators.created === 0} hrefFor={(row) => detailHref({ zoneId: row.id })}>
              <ZoneChart data={indicators.byZone} onSelect={(row) => router.push(detailHref({ zoneId: row.id }))} />
            </ChartCard>
            <ChartCard title="Fallas más frecuentes" rows={indicators.byCategory} empty={indicators.byCategory.length === 0} hrefFor={(row) => detailHref({ categoryId: row.id })}>
              <CategoryBars data={indicators.byCategory} hrefFor={(row) => detailHref({ categoryId: row.id })} />
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}

/** Tarjeta de gráfico con su vista de tabla (el dato nunca queda solo en el color o la forma). */
function ChartCard({ title, rows, empty, hrefFor, children }: { title: string; rows: CountRow[]; empty: boolean; hrefFor?: (row: CountRow) => string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-lg border border-line-soft bg-surface p-6 shadow-card">
      <h2 className="text-lg text-ink">{title}</h2>
      {hrefFor && <p className="mt-0.5 text-xs text-ink-meta">Haz clic en una barra para ver el detalle.</p>}
      <div className="mt-4">
        {empty ? <p className="py-10 text-center text-sm text-ink-secondary">Sin requerimientos en este período.</p> : children}
      </div>
      {!empty && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-bold text-accent">Ver como tabla</summary>
          <table className="mt-3 w-full text-left">
            <thead>
              <tr className="border-b border-line-soft">
                <th scope="col" className="py-2 font-bold text-ink">Detalle</th>
                <th scope="col" className="py-2 text-right font-bold text-ink">Requerimientos</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line-soft last:border-b-0">
                  <td className="py-2 text-ink">
                    {hrefFor && row.count > 0
                      ? <Link href={hrefFor(row)} className="font-bold text-accent underline underline-offset-2">{row.label}</Link>
                      : row.label}
                  </td>
                  <td className="py-2 text-right tabular-nums text-ink">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
