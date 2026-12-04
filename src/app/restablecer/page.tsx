"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthShell } from "@/components/session/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { continueSignedIn, requestPasswordReset, updatePassword } from "@/data/auth";
import { hasGoogleSession } from "@/data/google-auth";
import { fieldErrors, loginSchema, passwordPairSchema } from "@/lib/schemas";

/**
 * Recuperar la contraseña. Sin sesión: pide el correo y Supabase envía un enlace. Al volver por
 * `/auth/callback?origen=clave`, llega aquí con `?paso=nueva` y la sesión abierta para elegir la nueva.
 */
export default function ResetPasswordPage() {
  const [step, setStep] = useState<"pedir" | "nueva" | null>(null);
  const [linkError, setLinkError] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Lectura única de la URL al montar (no existe en el render del servidor).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLinkError(params.get("error") === "ENLACE");
    setStep(params.get("paso") === "nueva" && hasGoogleSession() ? "nueva" : "pedir");
  }, []);

  return (
    <AuthShell title={step === "nueva" ? "Nueva contraseña" : "Recuperar contraseña"} subtitle="PostventAXIS">
      {step === null ? (
        <p role="status" className="text-sm text-ink-secondary">Cargando…</p>
      ) : step === "nueva" ? (
        <NewPassword />
      ) : (
        <RequestLink linkError={linkError} />
      )}
    </AuthShell>
  );
}

function RequestLink({ linkError }: { linkError: boolean }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFailure(null);
    const parsed = loginSchema.shape.email.safeParse(email);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      const result = await requestPasswordReset(parsed.data);
      if (result.ok) setSentTo(parsed.data);
      else
        setFailure(
          result.reason === "LIMITE"
            ? "Se enviaron demasiados correos. Espera unos minutos e inténtalo de nuevo."
            : result.reason === "NO_DISPONIBLE"
              ? "La recuperación de contraseña no está disponible en este momento."
              : "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.",
        );
    } finally {
      setSubmitting(false);
    }
  }

  if (sentTo) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="success">Si <strong>{sentTo}</strong> tiene una cuenta con contraseña, te enviamos un enlace para crear una nueva. Ábrelo desde este mismo navegador.</Notice>
        <Link href="/login" className="text-sm font-bold text-accent hover:underline">Volver al ingreso</Link>
      </div>
    );
  }
  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {linkError && <Notice tone="danger">El enlace ya no es válido o se abrió en otro navegador. Pide uno nuevo.</Notice>}
      <p className="text-sm text-ink">Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva contraseña.</p>
      <Input label="Correo" name="restablecer-email" type="email" inputMode="email" autoComplete="email" value={email} error={error} onChange={(event) => setEmail(event.target.value)} />
      {failure && <Notice tone="danger">{failure}</Notice>}
      <Button type="submit" size="lg" fullWidth disabled={submitting}>{submitting ? "Enviando…" : "Enviar enlace"}</Button>
      <Link href="/login" className="text-center text-sm font-bold text-accent hover:underline">Volver al ingreso</Link>
    </form>
  );
}

function NewPassword() {
  const router = useRouter();
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFailure(null);
    const parsed = passwordPairSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const result = await updatePassword(parsed.data.password);
      if (!result.ok) {
        setFailure(
          result.reason === "CLAVE_DEBIL"
            ? "Esa contraseña es muy fácil de adivinar. Elige otra."
            : result.reason === "MISMA_CLAVE"
              ? "Elige una contraseña distinta de la anterior."
              : result.reason === "SIN_SESION"
                ? "El enlace venció. Pide uno nuevo."
                : "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.",
        );
        return;
      }
      const next = await continueSignedIn();
      router.replace(next.ok ? next.next : "/login?aviso=CLAVE_ACTUALIZADA");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <Input label="Nueva contraseña" name="nueva-password" type="password" autoComplete="new-password" value={form.password} error={errors.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} />
      <p className="-mt-2 text-xs text-ink-meta">Al menos 8 caracteres, con letras y números.</p>
      <Input label="Repite la contraseña" name="nueva-confirm" type="password" autoComplete="new-password" value={form.confirm} error={errors.confirm} onChange={(event) => setForm((current) => ({ ...current, confirm: event.target.value }))} />
      {failure && <Notice tone="danger">{failure}</Notice>}
      <Button type="submit" size="lg" fullWidth disabled={submitting}>{submitting ? "Guardando…" : "Guardar contraseña"}</Button>
    </form>
  );
}
