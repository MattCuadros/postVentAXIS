import type { ReactNode } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { RoleHeader } from "@/components/session/role-header";
import { SideNav } from "@/components/session/side-nav";

const NAVIGATION = [
  { href: "/admin", label: "Indicadores" },
  { href: "/admin/estadisticas", label: "Estadísticas por zona" },
  { href: "/admin/requerimientos", label: "Requerimientos" },
  { href: "/admin/mal-ingresados", label: "Mal ingresados" },
  { href: "/admin/nuevo-requerimiento", label: "Ingresar requerimiento" },
  { href: "/admin/calendario", label: "Calendario" },
  { href: "/admin/documentos", label: "Cargar documento" },
  { href: "/admin/indicadores-obra", label: "Indicadores de obra" },
  { href: "/admin/usuarios", label: "Usuarios", badge: "solicitudes" as const },
  { href: "/admin/obras", label: "Obras y unidades", badge: "obras" as const },
  { href: "/admin/equipos", label: "Equipos de trabajo" },
  { href: "/admin/cierre", label: "Cierre de obra" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <RoleHeader />
      <div className="flex flex-1 flex-col md:flex-row">
        <SideNav items={NAVIGATION} label="Navegación de administración" rootHref="/admin" />
        <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <AxisBand />
    </div>
  );
}
