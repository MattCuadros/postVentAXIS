"use client";

import Link from "next/link";
import { useState } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { PhoneVerification } from "@/components/session/phone-verification";
import { RoleHeader } from "@/components/session/role-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { hasGoogleSession } from "@/data/google-auth";
import { useSession } from "@/data/session-context";
import { useDataContext } from "@/data/store-context";
import { verificationMessage } from "@/data/verification";
import { ROLE_HOME } from "@/lib/role-home";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { ROLE_LABEL } from "@/lib/user-import";

/** Mis datos: nombre, correo, perfil y teléfono (este último lo puede cambiar la propia persona). */
export default function PerfilPage() {
  const { user } = useSession();
  const { state, dispatch } = useDataContext();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!user) return null;
  const realSession = hasGoogleSession();
  const zones = state.zones.filter((zone) => user.zoneIds.includes(zone.id)).map((zone) => zone.name);
  const projects = state.projects.filter((project) => user.projectIds.includes(project.id)).map((project) => project.name);

  function savePhoneLocally(phone: string) {
    dispatch({ type: "UPSERT_USER", user: { ...user!, phone } });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <RoleHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pb-8 pt-6 sm:px-6">
        <Link href={ROLE_HOME[user.role]} className="mb-2 text-sm font-bold text-accent hover:underline">← Volver</Link>
        <PageHeader title="Mi perfil" subtitle="Tus datos de contacto en PostventAXIS." />

        {notice && <Notice tone="success" className="mt-5" onDismiss={() => setNotice(null)}>{notice}</Notice>}

        <Card className="mt-6 border border-line-soft p-5 sm:p-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs font-bold text-ink-secondary">Nombre</dt><dd className="text-ink">{user.name}</dd></div>
            <div><dt className="text-xs font-bold text-ink-secondary">Correo</dt><dd className="text-ink">{user.email}</dd></div>
            <div><dt className="text-xs font-bold text-ink-secondary">Perfil</dt><dd className="text-ink">{ROLE_LABEL[user.role]}</dd></div>
            {zones.length > 0 && <div><dt className="text-xs font-bold text-ink-secondary">Zonas</dt><dd className="text-ink">{zones.join(", ")}</dd></div>}
            {projects.length > 0 && <div><dt className="text-xs font-bold text-ink-secondary">Obras</dt><dd className="text-ink">{projects.join(", ")}</dd></div>}
            <div><dt className="text-xs font-bold text-ink-secondary">Teléfono</dt><dd className="text-ink">{user.phone || "Sin teléfono"}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-ink-meta">El nombre, el correo y el perfil los administra el superadministrador.</p>

          <hr className="my-5 border-line-soft" />
          {editing ? (
            <div className="flex flex-col gap-3">
              <h2 className="text-lg font-bold text-accent">Cambiar teléfono</h2>
              <PhoneVerification
                purpose="TELEFONO"
                initialPhone={user.phone}
                submitLabel="Guardar teléfono"
                skipVerification={!realSession}
                onUnverified={async (phone) => {
                  if (!realSession) return null;
                  const { data, error } = await supabaseBrowser().rpc("update_my_phone", { p_phone: phone });
                  const status = (data as { status?: string } | null)?.status;
                  return error || status !== "OK" ? verificationMessage(status ?? "ERROR") : null;
                }}
                onDone={(phone, verified) => {
                  savePhoneLocally(phone);
                  setEditing(false);
                  setNotice(verified ? `Confirmamos tu correo y guardamos tu nuevo teléfono ${phone}.` : `Guardamos tu nuevo teléfono ${phone}.`);
                }}
              />
              <button type="button" className="self-start text-sm font-bold text-accent hover:underline" onClick={() => setEditing(false)}>Cancelar</button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => { setNotice(null); setEditing(true); }}>Cambiar teléfono</Button>
          )}
        </Card>
      </main>
      <AxisBand />
    </div>
  );
}
