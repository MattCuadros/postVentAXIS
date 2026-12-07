"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { hasGoogleSession } from "@/data/google-auth";
import { notifyAccessRequestsChanged } from "@/data/use-pending-access-requests";
import { formatShortDate } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/browser";

export interface AccessRequest {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  /** Correo y teléfono confirmados con el código enviado al correo. */
  verified: boolean;
  createdAt: string;
}

/** Pendientes del directorio (solo con sesión de Google de un superadministrador). */
async function loadRequests(): Promise<AccessRequest[]> {
  if (!hasGoogleSession()) return [];
  const { data, error } = await supabaseBrowser().rpc("list_access_requests");
  return error || !Array.isArray(data) ? [] : (data as AccessRequest[]);
}

/**
 * Personas de Axis que entraron con Google y aún no tienen usuario. "Dar de alta" abre el formulario
 * con su nombre y correo; al crear el usuario se le avisa por correo (ver /api/access/approve).
 */
export function AccessRequests({
  refreshKey,
  onApprove,
  canReject = true,
  approveLabel = "Dar de alta",
  description = "Personas que solicitaron acceso (con Google o con correo y contraseña) y esperan que les asignes un perfil.",
}: {
  refreshKey: number;
  onApprove: (request: AccessRequest) => void;
  /** Rechazar queda solo para el superadministrador (la base de datos lo exige). */
  canReject?: boolean;
  approveLabel?: string;
  description?: string;
}) {
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void loadRequests().then((loaded) => {
      setRequests(loaded);
      // El distintivo del menú se recuenta con la lista al día.
      notifyAccessRequestsChanged();
    });
  }, []);
  useEffect(reload, [reload, refreshKey]);

  async function reject(request: AccessRequest) {
    if (!window.confirm(`¿Rechazar la solicitud de ${request.email}? No se le enviará ningún correo.`)) return;
    setBusy(request.id);
    setError(null);
    const { data, error: rpcError } = await supabaseBrowser().rpc("resolve_access_request", { p_email: request.email, p_status: "RECHAZADA" });
    setBusy(null);
    if (rpcError || (data as { status?: string } | null)?.status !== "OK") setError("No pudimos rechazar la solicitud. Inténtalo nuevamente.");
    reload();
  }

  if (requests.length === 0) return null;
  return (
    <section aria-labelledby="access-requests-title" className="mt-6 rounded-lg border border-line-soft bg-surface p-5 shadow-card">
      <h2 id="access-requests-title" className="text-lg font-bold text-accent">
        Solicitudes de acceso <span className="tabular-nums text-ink-meta">({requests.length})</span>
      </h2>
      <p className="mt-1 text-sm text-ink-secondary">{description}</p>
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
      <ul className="mt-4 divide-y divide-line-soft">
        {requests.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="font-bold text-ink">{request.name ?? request.email}</p>
              <p className="text-sm text-ink-secondary">
                {request.email} · {request.phone ?? "sin teléfono"} · desde el {formatShortDate(request.createdAt)}
              </p>
              <p className={request.verified ? "text-xs font-bold text-success" : "text-xs text-ink-meta"}>
                {request.verified ? "Correo confirmado" : "Correo sin confirmar por código"}
              </p>
            </div>
            <div className="flex gap-2">
              {canReject && <Button variant="secondary" disabled={busy === request.id} onClick={() => reject(request)}>Rechazar</Button>}
              <Button disabled={busy === request.id} onClick={() => onApprove(request)}>{approveLabel}</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
