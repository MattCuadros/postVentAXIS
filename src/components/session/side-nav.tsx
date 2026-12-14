"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePendingAccessRequests } from "@/data/use-pending-access-requests";
import { useVisibleState } from "@/data/use-show-examples";
import { cn } from "@/lib/cn";

export interface NavItem {
  href: string;
  label: string;
  /** Distintivo rojo: solicitudes de acceso pendientes, u obras por validar del Coordinador. */
  badge?: "solicitudes" | "obras";
}

/**
 * Navegación de sección: pestañas horizontales en móvil, barra lateral desde `md`.
 * Un ítem queda activo si la ruta actual es la suya o una subruta (salvo la raíz del rol, que solo
 * se activa en sí misma o en el detalle de tickets).
 */
export function SideNav({ items, label, rootHref }: { items: NavItem[]; label: string; rootHref: string }) {
  const pathname = usePathname();
  const pending = usePendingAccessRequests(items.some((item) => item.badge === "solicitudes"));
  const { state } = useVisibleState();
  const projectsToReview = state.projects.filter((project) => project.approvalStatus === "PENDIENTE").length;

  function isActive(href: string): boolean {
    if (href === rootHref) {
      return pathname === rootHref || pathname.startsWith(`${rootHref}/tickets`);
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <nav aria-label={label} className="shrink-0 border-b border-line-soft bg-surface md:w-60 md:border-b-0 md:border-r">
      <div className="flex gap-1 overflow-x-auto px-4 py-3 md:sticky md:top-[var(--role-header-height,98px)] md:max-h-[calc(100dvh-var(--role-header-height,98px))] md:overflow-y-auto md:flex-col md:gap-2 md:py-6">
        {items.map(({ href, label: itemLabel, badge }) => {
          const active = isActive(href);
          const count = badge === "solicitudes" ? pending : badge === "obras" ? projectsToReview : 0;
          const what = badge === "obras"
            ? count === 1 ? "obra por validar" : "obras por validar"
            : count === 1 ? "solicitud de acceso pendiente" : "solicitudes de acceso pendientes";
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              aria-label={count > 0 ? `${itemLabel}: ${count} ${what}` : undefined}
              className={cn(
                "flex shrink-0 items-center justify-between gap-3 rounded-md px-4 py-2.5 text-sm transition-colors",
                active ? "bg-accent-soft font-bold text-accent" : "text-ink-secondary hover:bg-surface-secondary hover:text-accent",
              )}
            >
              <span>{itemLabel}</span>
              {count > 0 && (
                <span aria-hidden className="relative flex h-5 min-w-5 items-center justify-center">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-pill bg-danger opacity-40 motion-reduce:animate-none" />
                  <span className="relative inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-danger px-1.5 text-xs font-bold tabular-nums text-white">
                    {count}
                  </span>
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
