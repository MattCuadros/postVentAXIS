import type { ReactNode } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { RoleHeader } from "@/components/session/role-header";
import { SideNav } from "@/components/session/side-nav";

const NAVIGATION = [
  { href: "/admin-obra", label: "Indicadores" },
  { href: "/admin-obra/cierre", label: "Cierre de obra" },
];

/** Administrador de obra: indicadores (solo lectura) y carga de documentos del cierre de obra. */
export default function AdminObraLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <RoleHeader />
      <div className="flex flex-1 flex-col md:flex-row">
        <SideNav items={NAVIGATION} label="Navegación del administrador de obra" rootHref="/admin-obra" />
        <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <AxisBand />
    </div>
  );
}
