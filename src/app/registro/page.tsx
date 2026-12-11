"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell } from "@/components/session/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { signUpWithPassword, type SignUpFailure } from "@/data/auth";
import { fieldErrors, registerSchema } from "@/lib/schemas";

const FAILURES: Record<SignUpFailure, string> = {
  NO_DISPONIBLE: "La creación de cuentas no está disponible en este momento. Intenta más tarde.",
  CLAVE_DEBIL: "Esa contraseña es muy fácil de adivinar. Elige otra.",
  LIMITE: "Se enviaron demasiados correos. Espera unos minutos e inténtalo de nuevo.",
  ERROR_RED: "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.",
};

/**
 * Crear cuenta con correo y contraseña. Supabase envía un enlace para confirmar el correo; al
 * abrirlo, la persona deja su solicitud de acceso y el superadministrador o el encargado zonal la
 * da de alta con su perfil.
 */
export default function RegisterPage() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<SignUpFailure | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const field = (key: keyof typeof form) => ({
    name: `registro-${key}`,
    value: form[key],
    error: errors[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFailure(null);
    const parsed = registerSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const result = await signUpWithPassword(parsed.data);
      if (result.ok) setSentTo(parsed.data.email);
      else setFailure(result.reason);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell title="Crear cuenta" subtitle="PostventAXIS">
      {sentTo ? (
        <div className="flex flex-col gap-4">
          <Notice tone="success">
            Te enviamos un enlace a <strong>{sentTo}</strong> para confirmar tu correo. Ábrelo desde este mismo navegador para enviar tu solicitud de acceso.
          </Notice>
          <p className="text-sm text-ink-secondary">Si no llega en unos minutos, revisa la carpeta de spam. Si ya tenías cuenta, ingresa con tu contraseña o recupérala.</p>
          <Link href="/login" className="text-sm font-bold text-accent hover:underline">Volver al ingreso</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <p className="text-sm text-ink">Crea tu cuenta y solicita acceso. El superadministrador o el Jefe PostVenta de tu zona te dará de alta.</p>
          <Input label="Nombre y apellido" autoComplete="name" {...field("name")} />
          <Input label="Correo" type="email" inputMode="email" autoComplete="email" {...field("email")} />
          <Input label="Teléfono" type="tel" inputMode="tel" autoComplete="tel" placeholder="+56 9 1234 5678" {...field("phone")} />
          <Input label="Contraseña" type="password" autoComplete="new-password" {...field("password")} />
          <p className="-mt-2 text-xs text-ink-meta">Al menos 8 caracteres, con letras y números.</p>
          <Input label="Repite la contraseña" type="password" autoComplete="new-password" {...field("confirm")} />
          {failure && <Notice tone={failure === "NO_DISPONIBLE" ? "info" : "danger"}>{FAILURES[failure]}</Notice>}
          <Button type="submit" size="lg" fullWidth disabled={submitting}>{submitting ? "Creando cuenta…" : "Crear cuenta"}</Button>
          <Link href="/login" className="text-center text-sm font-bold text-accent hover:underline">Ya tengo cuenta</Link>
        </form>
      )}
    </AuthShell>
  );
}
