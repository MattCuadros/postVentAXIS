import type { OnboardingProgressSummary } from "@/lib/capsules";
import { cn } from "@/lib/cn";

/** Barra de avance del Onboarding, la misma en la pantalla, el banner y el menú Ayuda. */
export function OnboardingProgressBar({ progress, className }: { progress: OnboardingProgressSummary; className?: string }) {
  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label="Avance del Onboarding"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        className="h-2 w-full overflow-hidden rounded-pill bg-accent-soft"
      >
        <div
          className={cn("h-full rounded-pill transition-[width] duration-500 ease-axis-out", progress.complete ? "bg-success" : "bg-brand-orange")}
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-ink-secondary">
        {progress.seen} de {progress.total} cápsulas vistas · {progress.percent}%
      </p>
    </div>
  );
}
