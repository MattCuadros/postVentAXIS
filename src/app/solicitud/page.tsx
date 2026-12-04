"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { AxisLogo } from "@/components/brand/axis-logo";
import { Tagline } from "@/components/brand/tagline";
import { PhoneVerification } from "@/components/session/phone-verification";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { signOutGoogle } from "@/data/google-auth";
import { submitAccessRequest, verificationMessage } from "@/data/verification";
import { supabaseBrowser } from "@/lib/supabase/browser";

type Identity = { email: string; name: string | null; phone: string; passwordAccount: boolean } | null;

/**
 * Solicitud de acceso: llega aquí quien entró con Google (cuenta de Axis) y aún no tiene usuario.
 * Deja su teléfono, lo confirma con el código que llega a su correo y el superadministrador recibe
 * el aviso. Después la sesión de Google se cierra.
 */
export default function SolicitudPage() {
  const [identity, setIdentity] = useState<Identity | undefined>(undefined);
  const [done, setDone] = useState<{ verified: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void supabaseBrowser().auth.getUser().then(({ data }) => {
      if (cancelled) return;
      const user = data.user;
      const meta = (user?.user_metadata ?? {}) as { full_name?: string; name?: string; phone?: string };
      setIdentity(
        user?.email
          ? {
              email: user.email,
              name: meta.full_name ?? meta.name ?? null,
              phone: typeof meta.phone === "string" ? meta.phone : "",
              // Cuenta con contraseña: Supabase ya confirmó el correo con su enlace; no hace falta código.
              passwordAccount: user.app_metadata?.provider === "email",
            }
          : null,
      );
    }, () => !cancelled && setIdentity(null));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="flex min-h-full flex-1 flex-col bg-surface">
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 py-10 sm:justify-center">
        <div className="mb-8 flex flex-col items-center gap-6 text-center">
          <AxisLogo width={180} priority />
          <div>
            <h1 className="text-2xl font-bold text-accent">Solicitar acceso</h1>
            <p className="mt-2 text-sm text-ink-secondary">PostventAXIS</p>
          </div>
        </div>

        <Card className="border border-line-soft p-5 sm:p-6">
          {identity === undefined ? (
            <p role="status" className="text-sm text-ink-secondary">Cargando…</p>
          ) : identity === null ? (
            <div className="flex flex-col gap-4">
              <Notice tone="info">Para solicitar acceso, ingresa primero con tu cuenta de Google o con tu correo y contraseña.</Notice>
              <Link href="/login" className="text-sm font-bold text-accent hover:underline">Ir al ingreso</Link>
            </div>
          ) : done ? (
            <div className="flex flex-col gap-4">
              <Notice tone="success">
                {identity.passwordAccount
                  ? "Listo: tu correo ya está confirmado y enviamos tu solicitud de acceso."
                  : done.verified
                    ? "Listo: confirmamos tu correo y tu teléfono, y enviamos tu solicitud al superadministrador."
                    : "Listo: enviamos tu solicitud al superadministrador."}{" "}
                Te avisaremos a {identity.email} cuando puedas ingresar.
              </Notice>
              <Link href="/login" className="text-sm font-bold text-accent hover:underline">Volver al ingreso</Link>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-ink">
                {identity.name ? <><strong>{identity.name}</strong>, tu </> : "Tu "}correo <strong>{identity.email}</strong> aún no está dado de alta.
                Déjanos tu teléfono y le enviaremos tu solicitud al superadministrador.
              </p>
              <PhoneVerification
                purpose="SOLICITUD"
                submitLabel="Enviar solicitud"
                initialPhone={identity.phone}
                skipVerification={identity.passwordAccount}
                onUnverified={async (phone) => {
                  const result = await submitAccessRequest(phone);
                  return result.ok ? null : verificationMessage(result.reason);
                }}
                onDone={(_phone, verified) => {
                  setDone({ verified });
                  void signOutGoogle();
                }}
              />
            </div>
          )}
        </Card>

        <Tagline className="mt-10" />
      </section>
      <AxisBand />
    </main>
  );
}
