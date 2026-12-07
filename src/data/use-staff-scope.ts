"use client";

import { useMemo } from "react";
import { useSession } from "@/data/session-context";
import { useDataContext } from "@/data/store-context";

/**
 * Alcance del personal Axis: el superadministrador trabaja sobre todas las zonas (puede hacer todo
 * lo que hace un encargado); el encargado, solo sobre las suyas. `ticketBase` es la ruta del
 * detalle del requerimiento en la sección del rol.
 */
export function useStaffScope(): { zoneIds: string[] | undefined; isAdmin: boolean; ticketBase: string; home: string } {
  const { user } = useSession();
  const { state } = useDataContext();
  const isAdmin = user?.role === "ADMIN";
  const allZoneIds = useMemo(() => state.zones.map((zone) => zone.id), [state.zones]);
  return {
    zoneIds: isAdmin ? allZoneIds : user?.zoneIds,
    isAdmin,
    ticketBase: isAdmin ? "/admin/requerimientos" : "/encargado/tickets",
    home: isAdmin ? "/admin/requerimientos" : "/encargado",
  };
}
