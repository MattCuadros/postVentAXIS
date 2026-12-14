import type { ReactNode } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { RoleHeader } from "@/components/session/role-header";
import { SideNav } from "@/components/session/side-nav";

/** Gerente: solo lectura de todas las zonas. */
const NAVIGATION = [
  { href: "/gerencia", label: "Estadísticas por zona" },
  { href: "/gerencia/indicadores", label: "Indicadores" },
  { href: "/gerencia/indicadores-obra", label: "Indicadores de obra" },
  { href: "/gerencia/requerimientos", label: "Requerimientos" },
];

export default function GerenteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <RoleHeader />
      <div className="flex flex-1 flex-col md:flex-row">
        <SideNav items={NAVIGATION} label="Navegación de gerencia" rootHref="/gerencia" />
        <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <AxisBand />
    </div>
  );
}
