"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { AGENDA_DURATION, type AgendaItem } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { daysOpen, formatLongDate, formatShortDate, todayIso, unitLabel } from "@/lib/format";
import { agendaForDay, computeStaffSummary, timelinePercent } from "@/lib/staff-summary";
import type { Project, Ticket, TicketCategory, Unit } from "@/types/domain";

const KIND_LABEL = { VISITA: "Visita", TRABAJO: "Trabajo" } as const;
/** Franja horaria de la miniatura del día (la jornada del calendario). */
const DAY_START = 8;
const DAY_END = 18;
const HOUR_TICKS = [8, 10, 12, 14, 16, 18];

/** "08:00" */
function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/** Hora local actual "HH:mm". */
function currentTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("es") + text.slice(1);
}

const weekdayFormat = new Intl.DateTimeFormat("es-CL", { weekday: "long" });
const monthFormat = new Intl.DateTimeFormat("es-CL", { month: "long" });

interface StaffSummaryProps {
  /** Requerimientos que suman en las cifras (sin los de ejemplo, salvo que se pidan). */
  statsTickets: Ticket[];
  /** Todos los requerimientos del alcance: la agenda de hoy muestra lo mismo que el calendario. */
  agendaTickets: Ticket[];
  units: Unit[];
  projects: Project[];
  categories: TicketCategory[];
  /** Ruta base del detalle, ej. "/encargado/tickets". */
  basePath: string;
  calendarHref: string;
  /** Hay requerimientos de ejemplo que no se están sumando. */
  examplesLeftOut: boolean;
}

/** Resumen de inicio del Jefe PostVenta: últimos ingresos, cifras clave y agenda de hoy, de un vistazo. */
export function StaffSummary({
  statsTickets,
  agendaTickets,
  units,
  projects,
  categories,
  basePath,
  calendarHref,
  examplesLeftOut,
}: StaffSummaryProps) {
  const summary = useMemo(() => computeStaffSummary(statsTickets), [statsTickets]);
  const today = todayIso();
  const agenda = useMemo(() => agendaForDay(agendaTickets, today), [agendaTickets, today]);

  const place = (ticket: Ticket) => {
    const unit = units.find((item) => item.id === ticket.unitId);
    const project = projects.find((item) => item.id === unit?.projectId);
    return [project?.name, unit ? unitLabel(unit) : null].filter(Boolean).join(" · ") || "—";
  };
  const categoryName = (ticket: Ticket) => categories.find((item) => item.id === ticket.categoryId)?.name ?? "—";
  const oldest = summary.oldestOpen;
  const oldestDays = oldest ? daysOpen(oldest) : 0;

  return (
    <section aria-label="Resumen" className="mt-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,7fr)]">
        <SummaryCard title="Últimos ingresados" action={summary.newThisWeek > 0 ? `${summary.newThisWeek} en los últimos 7 días` : undefined}>
          {summary.latest.length === 0 ? (
            <p className="text-sm text-ink-secondary">Aún no hay requerimientos ingresados.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line-soft">
              {summary.latest.map((ticket) => (
                <li key={ticket.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`${basePath}/${ticket.id}`} className="text-sm font-bold text-accent underline underline-offset-2">
                      {ticket.folio}
                    </Link>
                    <span className="shrink-0 text-xs text-ink-meta">{formatShortDate(ticket.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-ink">{place(ticket)}</p>
                  <p className="truncate text-xs text-ink-secondary">{categoryName(ticket)}</p>
                </li>
              ))}
            </ul>
          )}
        </SummaryCard>

        <SummaryCard title="Cómo vamos">
          <dl className="grid grid-cols-3 gap-2">
            <Figure label="Abiertos" value={summary.open} />
            <Figure label="Por revisar" value={summary.toReview} highlight={summary.toReview > 0} />
            <Figure label="Esperando conformidad" value={summary.awaitingConformity} />
          </dl>
          <div className="mt-4 border-t border-line-soft pt-4">
            <p className="text-xs font-bold text-ink-secondary">Más antiguo sin cerrar</p>
            {oldest ? (
              <>
                <p className="mt-1 text-lg font-bold text-ink">
                  {formatLongDate(oldest.createdAt)}
                  <span className="ml-2 text-sm font-normal text-ink-secondary">
                    {oldestDays} {oldestDays === 1 ? "día" : "días"} abierto
                  </span>
                </p>
                <p className="mt-1 text-sm text-ink">
                  <Link href={`${basePath}/${oldest.id}`} className="font-bold text-accent underline underline-offset-2">
                    {oldest.folio}
                  </Link>{" "}
                  · {place(oldest)}
                </p>
                <StatusBadge status={oldest.status} className="mt-2" />
              </>
            ) : (
              <p className="mt-1 text-sm text-ink-secondary">No hay requerimientos abiertos.</p>
            )}
          </div>
          {examplesLeftOut && <p className="mt-4 text-xs text-ink-meta">Las cifras no incluyen datos de ejemplo.</p>}
        </SummaryCard>

        <TodayCard agenda={agenda} today={today} place={place} basePath={basePath} calendarHref={calendarHref} />
      </div>
    </section>
  );
}

function SummaryCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-lg border border-line-soft bg-surface p-4 shadow-card sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {action && <span className="text-xs text-ink-meta">{action}</span>}
      </div>
      {children}
    </div>
  );
}

function Figure({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={cn("flex flex-col-reverse justify-end rounded-md bg-surface-warm px-3 py-2.5", highlight && "ring-1 ring-inset ring-brand-orange")}>
      <dt className="mt-0.5 text-xs leading-tight text-ink-secondary">{label}</dt>
      <dd className="text-xl font-bold tabular-nums text-accent">{value}</dd>
    </div>
  );
}

interface TodayCardProps {
  agenda: AgendaItem[];
  today: string;
  place: (ticket: Ticket) => string;
  basePath: string;
  calendarHref: string;
}

/** Miniatura del calendario de hoy: franja de 08:00 a 18:00 con las visitas y trabajos, y su lista. */
function TodayCard({ agenda, today, place, basePath, calendarHref }: TodayCardProps) {
  const date = new Date(`${today}T12:00:00`);
  const timed = agenda.filter((item): item is AgendaItem & { time: string } => item.time !== null);
  const nowTime = currentTime();
  const showNow = nowTime >= hourLabel(DAY_START) && nowTime < hourLabel(DAY_END);

  // Carriles para que dos eventos a la misma hora no se tapen.
  const lanes: number[] = [];
  const placed = timed.map((item) => {
    const left = timelinePercent(item.time, DAY_START, DAY_END);
    const width = Math.max(3, Math.min(100 - left, (AGENDA_DURATION[item.kind] / 60 / (DAY_END - DAY_START)) * 100));
    let lane = lanes.findIndex((end) => end <= left);
    if (lane === -1) lane = lanes.length;
    lanes[lane] = left + width;
    return { item, left, width, lane };
  });
  const laneCount = Math.max(1, lanes.length);

  return (
    <div className="flex flex-col rounded-lg border border-line-soft bg-surface p-4 shadow-card sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div aria-hidden className="flex w-12 flex-col overflow-hidden rounded-md border border-line-soft text-center">
            <span className="bg-accent py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">{monthFormat.format(date).slice(0, 3)}</span>
            <span className="py-0.5 text-lg font-bold leading-tight text-ink">{date.getDate()}</span>
          </div>
          <div>
            <h2 className="text-base font-bold text-ink">Hoy</h2>
            <p className="text-xs text-ink-secondary">{capitalize(`${weekdayFormat.format(date)} ${formatLongDate(today)}`)}</p>
          </div>
        </div>
        <Link href={calendarHref} className="shrink-0 text-sm font-bold text-accent hover:underline">
          Abrir calendario
        </Link>
      </div>

      <div aria-hidden className="relative mt-1">
        <div className="relative rounded-md bg-surface-warm" style={{ height: `${laneCount * 22 + 8}px` }}>
          {HOUR_TICKS.map((hour) => (
            <span
              key={hour}
              className="absolute inset-y-0 border-l border-line-soft"
              style={{ left: `${timelinePercent(hourLabel(hour), DAY_START, DAY_END)}%` }}
            />
          ))}
          {placed.map(({ item, left, width, lane }) => (
            <span
              key={item.id}
              title={`${item.time} · ${KIND_LABEL[item.kind]} · ${item.ticket.folio}`}
              className={cn(
                "absolute h-[18px] truncate rounded-[3px] px-1 text-[10px] font-semibold leading-[18px]",
                item.done
                  ? "bg-surface-secondary text-ink-secondary ring-1 ring-inset ring-line"
                  : item.kind === "VISITA"
                    ? "bg-accent-soft text-accent ring-1 ring-inset ring-accent/40"
                    : "bg-accent text-white",
              )}
              style={{ left: `${left}%`, width: `${width}%`, top: `${lane * 22 + 4}px` }}
            >
              {item.ticket.folio}
            </span>
          ))}
          {showNow && (
            <span
              className="absolute inset-y-0 w-0.5 rounded-pill bg-brand-orange"
              style={{ left: `${timelinePercent(nowTime, DAY_START, DAY_END)}%` }}
            />
          )}
        </div>
        <div className="relative mt-1 h-4 text-[10px] text-ink-meta">
          {HOUR_TICKS.map((hour) => (
            <span
              key={hour}
              className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
              style={{ left: `${timelinePercent(hourLabel(hour), DAY_START, DAY_END)}%` }}
            >
              {hourLabel(hour)}
            </span>
          ))}
        </div>
      </div>

      {agenda.length === 0 ? (
        <p className="mt-3 text-sm text-ink-secondary">No hay visitas ni trabajos agendados para hoy.</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-line-soft">
          {agenda.map((item) => (
            <li key={item.id} className="flex items-baseline gap-3 py-2 first:pt-0 last:pb-0">
              <span className="w-16 shrink-0 text-sm font-bold tabular-nums text-ink">{item.time ?? "Todo el día"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">
                  <span className="font-semibold">{KIND_LABEL[item.kind]}</span> ·{" "}
                  <Link href={`${basePath}/${item.ticket.id}`} className="font-bold text-accent underline underline-offset-2">
                    {item.ticket.folio}
                  </Link>{" "}
                  · {place(item.ticket)}
                </p>
              </div>
              {item.done && <span className="shrink-0 text-xs text-ink-meta">Realizado</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
