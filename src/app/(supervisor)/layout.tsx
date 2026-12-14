import type { ReactNode } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { RoleHeader } from "@/components/session/role-header";
import { SideNav } from "@/components/session/side-nav";

/**
 * Supervisor: atiende los requerimientos de sus zonas como el Jefe PostVenta, sin crear obras,
 * unidades ni usuarios, y sin estadísticas ni cierre de obra.
 */
const NAVIGATION = [
  { href: "/supervisor", label: "Requerimientos" },
  { href: "/supervisor/nuevo-requerimiento", label: "Ingresar requerimiento" },
  { href: "/supervisor/calendario", label: "Calendario" },
  { href: "/supervisor/documentos", label: "Cargar documento" },
  { href: "/supervisor/equipos", label: "Equipos de trabajo" },
];

export default function SupervisorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <RoleHeader />
      <div className="flex flex-1 flex-col md:flex-row">
        <SideNav items={NAVIGATION} label="Navegación del supervisor" rootHref="/supervisor" />
        <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <AxisBand />
    </div>
  );
}
