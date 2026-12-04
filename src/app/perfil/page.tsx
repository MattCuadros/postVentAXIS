"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { PhoneVerification } from "@/components/session/phone-verification";
import { UserAvatar } from "@/components/session/user-avatar";
import { RoleHeader } from "@/components/session/role-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { hasGoogleSession } from "@/data/google-auth";
import { useSession } from "@/data/session-context";
import { useDataContext } from "@/data/store-context";
import { STORAGE_BUCKET, STORAGE_PREFIX } from "@/data/remote";
import { verificationMessage } from "@/data/verification";
import { avatarErrorMessage, blobToDataUrl, squareAvatar } from "@/lib/avatar-image";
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
    // Ya quedó guardado en el directorio por /api/verification/confirm; aquí solo se refleja.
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
          <AvatarEditor
            name={user.name}
            avatarUrl={user.avatarUrl ?? null}
            realSession={realSession}
            onSaved={(avatarUrl, message) => {
              dispatch({ type: "UPSERT_USER", user: { ...user, avatarUrl } });
              setNotice(message);
            }}
          />
          <hr className="my-5 border-line-soft" />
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
              {realSession ? (
                <PhoneVerification
                  purpose="TELEFONO"
                  initialPhone={user.phone}
                  submitLabel="Guardar teléfono"
                  requireVerification
                  onUnverified={async () => verificationMessage("VERIFICACION_REQUERIDA")}
                  onDone={(phone) => {
                    savePhoneLocally(phone);
                    setEditing(false);
                    setNotice(`Confirmamos el código y guardamos tu nuevo teléfono ${phone}.`);
                  }}
                />
              ) : (
                <Notice tone="info">
                  El teléfono se cambia confirmando un código que enviamos a tu correo registrado. Ingresa con tu cuenta (no desde la pantalla de pruebas) para cambiarlo.
                </Notice>
              )}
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

/**
 * Foto de perfil: se recorta cuadrada y se reduce en el navegador. Con sesión real se sube a
 * Supabase Storage (avatars/<id de Auth>.jpg) y se guarda la referencia; en la pantalla de pruebas
 * queda solo en este navegador.
 */
function AvatarEditor({ name, avatarUrl, realSession, onSaved }: {
  name: string;
  avatarUrl: string | null;
  realSession: boolean;
  onSaved: (avatarUrl: string | null, message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(file: File) {
    setError(null);
    setBusy(true);
    try {
      const blob = await squareAvatar(file);
      if (!realSession) {
        onSaved(await blobToDataUrl(blob), "Guardamos tu foto de perfil.");
        return;
      }
      const supabase = supabaseBrowser();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("SIN_SESION");
      const path = `avatars/${auth.user.id}.jpg`;
      const upload = await supabase.storage.from(STORAGE_BUCKET).upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (upload.error) throw new Error("SUBIDA");
      const reference = `${STORAGE_PREFIX}${path}?v=${Date.now()}`;
      const { data, error: rpcError } = await supabase.rpc("update_my_avatar", { p_url: reference });
      if (rpcError || (data as { status?: string } | null)?.status !== "OK") throw new Error("GUARDADO");
      onSaved(reference, "Guardamos tu foto de perfil.");
    } catch (caught) {
      setError(avatarErrorMessage(caught));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setError(null);
    setBusy(true);
    try {
      if (realSession) {
        const { data, error: rpcError } = await supabaseBrowser().rpc("update_my_avatar", { p_url: null });
        if (rpcError || (data as { status?: string } | null)?.status !== "OK") throw new Error("GUARDADO");
      }
      onSaved(null, "Quitamos tu foto de perfil.");
    } catch (caught) {
      setError(avatarErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <UserAvatar name={name} avatarUrl={avatarUrl} size={96} />
      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold text-ink">Foto de perfil</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Guardando…" : avatarUrl ? "Cambiar foto" : "Subir foto"}
          </Button>
          {avatarUrl && <Button variant="ghost" disabled={busy} onClick={remove}>Quitar</Button>}
        </div>
        <p className="text-xs text-ink-meta">JPG o PNG. Se recorta cuadrada.</p>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Elegir foto de perfil"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void save(file);
          }}
        />
      </div>
    </div>
  );
}
