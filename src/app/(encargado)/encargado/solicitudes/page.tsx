"use client";

import { useEffect, useState } from "react";
import { AccessRequests, type AccessRequest } from "@/components/admin/access-requests";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { useDataApi } from "@/data/api";
import { hasGoogleSession } from "@/data/google-auth";
import { remoteSyncMessage } from "@/data/remote";
import { normalizePhone } from "@/lib/phone";

/**
 * Solicitudes de acceso para el encargado zonal: puede darlas de alta solo como Propietario (lo
 * exige también `sync_entities`). Otro perfil, o rechazar, queda para el superadministrador.
 */
export default function SolicitudesEncargadoPage() {
  const api = useDataApi();
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [realSession, setRealSession] = useState<boolean | null>(null);
  // Las cookies de sesión solo existen en el navegador: se leen al montar.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setRealSession(hasGoogleSession()), []);

  async function approve(request: AccessRequest) {
    const name = request.name?.trim() || request.email;
    if (!window.confirm(`¿Dar de alta a ${name} (${request.email}) como Propietario?`)) return;
    setNotice(null);
    try {
      const users = await api.getUsers();
      const existing = users.find((user) => user.email.toLowerCase() === request.email.toLowerCase());
      if (existing && existing.role !== "PROPIETARIO") {
        setNotice({ tone: "danger", text: `${request.email} ya existe con otro perfil. Pídele al superadministrador que revise la solicitud.` });
        return;
      }
      if (existing) {
        if (!existing.active) await api.updateUser(existing.id, { active: true });
      } else {
        await api.createUser({
          name,
          email: request.email.toLowerCase(),
          phone: normalizePhone(request.phone ?? "") ?? "",
          role: "PROPIETARIO",
          zoneIds: [],
          projectIds: [],
          active: true,
        });
      }
      const response = await fetch("/api/access/approve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: request.email }) });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; emailed?: boolean };
      setNotice({
        tone: "success",
        text: result.ok && result.emailed
          ? `Dimos de alta a ${name} como Propietario y le avisamos por correo. Ahora asígnale su unidad desde el requerimiento o pídeselo al superadministrador.`
          : `Dimos de alta a ${name} como Propietario. No pudimos enviarle el aviso por correo: avísale tú que ya puede ingresar.`,
      });
    } catch (error) {
      setNotice({ tone: "danger", text: remoteSyncMessage(error) ?? "No pudimos dar de alta a esta persona. Inténtalo nuevamente." });
    } finally {
      setRefreshKey((key) => key + 1);
    }
  }

  return (
    <div className="pb-8">
      <PageHeader title="Solicitudes de acceso" subtitle="Personas que crearon su cuenta y esperan acceso a PostventAXIS." />
      {notice && <Notice tone={notice.tone} className="mb-4" onDismiss={() => setNotice(null)}>{notice.text}</Notice>}
      {realSession === null ? null : realSession ? (
        <>
          <AccessRequests
            refreshKey={refreshKey}
            onApprove={approve}
            canReject={false}
            approveLabel="Dar de alta como Propietario"
            description="Puedes darlas de alta como Propietario. Para otro perfil, o para rechazar una solicitud, avísale al superadministrador."
          />
          <p className="mt-6 text-sm text-ink-secondary">Cuando no hay solicitudes pendientes, esta lista queda vacía.</p>
        </>
      ) : (
        <Notice tone="info">Las solicitudes de acceso se ven al ingresar con tu cuenta (no desde la pantalla de pruebas).</Notice>
      )}
    </div>
  );
}
