import type { ReactNode } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { AxisLogo } from "@/components/brand/axis-logo";
import { Tagline } from "@/components/brand/tagline";
import { Card } from "@/components/ui/card";

/** Marco común de las pantallas de acceso sin sesión (crear cuenta, recuperar contraseña). */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-full flex-1 flex-col bg-surface">
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 py-10 sm:justify-center">
        <div className="mb-8 flex flex-col items-center gap-6 text-center">
          <AxisLogo width={180} priority />
          <div>
            <h1 className="text-2xl font-bold text-accent">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-ink-secondary">{subtitle}</p>}
          </div>
        </div>
        <Card className="border border-line-soft p-5 sm:p-6">{children}</Card>
        <Tagline className="mt-10" />
      </section>
      <AxisBand />
    </main>
  );
}
