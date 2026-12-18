import type { TeamOnboardingState } from "@/data/use-team-onboarding";
import { cn } from "@/lib/cn";

const DATE_FORMAT = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Celda «Onboarding» de la lista de Usuarios: barra y porcentaje de las cápsulas que le corresponden
 * al perfil de esa persona. Perfiles sin cápsulas: «Sin onboarding». Sin datos reales: guion.
 */
export function OnboardingProgressCell({ state, userId, userName }: { state: TeamOnboardingState; userId: string; userName: string }) {
  if (state.status === "cargando") {
    return <span className="inline-block h-2 w-24 animate-pulse rounded-pill bg-surface-secondary" aria-label="Cargando avance" />;
  }
  const progress = state.status === "lista" ? state.byUser.get(userId) : undefined;
  if (!progress) return <span className="text-ink-meta" title="Sin datos de Onboarding">—</span>;
  if (progress.total === 0) return <span className="text-xs text-ink-meta">Sin onboarding</span>;

  const lastSeen = progress.lastSeenAt ? DATE_FORMAT.format(new Date(progress.lastSeenAt)) : null;
  return (
    <div className="min-w-32" title={lastSeen ? `Última cápsula vista: ${lastSeen}` : "Aún no ve ninguna cápsula"}>
      <div className="flex items-center gap-2">
        <div
          role="progressbar"
          aria-label={`Avance del Onboarding de ${userName}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
          className="h-2 w-full min-w-20 overflow-hidden rounded-pill bg-accent-soft"
        >
          <div
            className={cn("h-full rounded-pill transition-[width] duration-500 ease-axis-out", progress.complete ? "bg-success" : "bg-brand-orange")}
            style={{ width: `${progress.percent}%` }}
          />
        </div>
        <span className={cn("w-11 shrink-0 text-right text-sm font-bold tabular-nums", progress.complete ? "text-success" : "text-ink")}>
          {progress.percent}%
        </span>
      </div>
      <p className="mt-1 text-xs text-ink-meta tabular-nums">
        {progress.complete ? "Completo" : `${progress.seen} de ${progress.total} cápsulas`}
      </p>
    </div>
  );
}
