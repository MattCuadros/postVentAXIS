"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { AxisLogo } from "@/components/brand/axis-logo";
import { Tagline } from "@/components/brand/tagline";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { signInWithPassword, type SignInFailure } from "@/data/auth";
import { isGoogleLoginAvailable, signInWithGoogle } from "@/data/google-auth";
import { isTestMode } from "@/lib/app-mode";
import { googleLoginErrorMessage, parseGoogleLoginError, type GoogleLoginError } from "@/lib/google-auth";
import { fieldErrors, loginSchema } from "@/lib/schemas";

type Failure = SignInFailure;

function failureMessage(reason: Failure, testMode: boolean): string {
  switch (reason) {
    case "CREDENCIALES_INVALIDAS":
      // Genérico a propósito: nunca se dice cuál de los dos datos falló.
      return "Correo o contraseña incorrectos.";
    case "NO_CONFIRMADO":
      return "Aún no confirmas tu correo. Abre el enlace que te enviamos al crear tu cuenta.";
    case "SOLICITUD":
      return "Recibimos tu solicitud de acceso. Te avisaremos a tu correo cuando esté habilitada.";
    case "RECHAZADA":
      return "Tu solicitud de acceso no fue aprobada. Si crees que es un error, consulta con el superadministrador.";
    case "INACTIVO":
      return "Tu usuario está desactivado. Consulta con el superadministrador.";
    case "LIMITE":
      return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
    case "ERROR_RED":
      return "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.";
    case "NO_DISPONIBLE":
      return testMode
        ? "El ingreso con contraseña no está disponible en este entorno. Entra a la pantalla de pruebas."
        : "El ingreso no está disponible en este momento. Intenta más tarde.";
  }
}

/** Avisos que llegan en ?aviso= (por ejemplo, al volver del enlace de confirmación del correo). */
const NOTICES: Record<string, string> = {
  CORREO_CONFIRMADO: "Confirmamos tu correo. Ingresa con tu correo y contraseña para continuar.",
  CLAVE_ACTUALIZADA: "Guardamos tu nueva contraseña. Ingresa con ella.",
};

/** Entrada a la app: correo y contraseña. En modo pruebas, además, acceso a la pantalla de pruebas. */
export default function LoginPage() {
  const router = useRouter();
  const testMode = isTestMode();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleAvailable, setGoogleAvailable] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<GoogleLoginError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // El motivo de un ingreso con Google rechazado llega en ?error= desde /auth/callback.
    const params = new URLSearchParams(window.location.search);
    const rejected = parseGoogleLoginError(params.get("error"));
    const aviso = params.get("aviso");
    void isGoogleLoginAvailable().then((available) => {
      if (cancelled) return;
      setGoogleAvailable(available);
      setGoogleError(rejected);
      setNotice(aviso ? NOTICES[aviso] ?? null : null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleGoogle() {
    if (googleBusy) return;
    setGoogleError(null);
    setGoogleBusy(true);
    const started = await signInWithGoogle().catch(() => false);
    if (!started) {
      setGoogleBusy(false);
      setGoogleError("ERROR");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFailure(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});

    setSubmitting(true);
    try {
      const result = await signInWithPassword(parsed.data.email, parsed.data.password);
      if (result.ok) {
        // /auth/listo trae el perfil del directorio y abre la sesión; /solicitud pide el acceso.
        router.replace(result.next);
      } else {
        setFailure(result.reason);
      }
    } catch {
      setFailure("ERROR_RED");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-full flex-1 flex-col bg-surface">
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 py-10 sm:justify-center">
        <div className="mb-10 flex flex-col items-center gap-6 text-center">
          <AxisLogo width={180} priority />
          <div>
            <h1 className="text-2xl font-bold text-accent">PostventAXIS</h1>
            <p className="mt-2 text-sm text-ink-secondary">Ingresa con tu correo y contraseña.</p>
          </div>
        </div>

        <Card className="border border-line-soft p-5 sm:p-6">
          {notice && <Notice tone="success" className="mb-4">{notice}</Notice>}
          {googleError && <Notice tone={googleError === "SOLICITUD" ? "info" : "danger"} className="mb-4">{googleLoginErrorMessage(googleError)}</Notice>}
          {googleAvailable && (
            <>
              <Button type="button" variant="secondary" size="lg" fullWidth disabled={googleBusy} onClick={handleGoogle}>
                <GoogleMark />
                {googleBusy ? "Abriendo Google…" : "Continuar con Google"}
              </Button>
              <p className="mt-2 text-center text-xs text-ink-secondary">Con tu cuenta de Google. Si aún no tienes acceso, podrás solicitarlo.</p>
              <div className="my-5 flex items-center gap-3 text-sm text-ink-secondary" aria-hidden>
                <span className="h-px flex-1 bg-line-soft" />
                o
                <span className="h-px flex-1 bg-line-soft" />
              </div>
            </>
          )}
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <Input
              label="Correo"
              name="login-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              error={errors.email}
              onChange={(event) => setEmail(event.target.value)}
            />

            <div className="flex w-full flex-col gap-1.5">
              <label className="text-sm font-bold text-ink" htmlFor="login-password">Contraseña</label>
              <div className="relative">
                <input
                  id="login-password"
                  name="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? "login-password-error" : undefined}
                  onChange={(event) => setPassword(event.target.value)}
                  className={
                    "h-10 w-full rounded-md border bg-surface pl-3 pr-20 text-sm text-ink transition-colors placeholder:text-ink-muted focus:outline-none focus:ring-2 " +
                    (errors.password ? "border-danger focus:border-danger focus:ring-danger" : "border-line focus:border-accent focus:ring-accent")
                  }
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-controls="login-password"
                  className="absolute inset-y-0 right-0 rounded-r-md px-3 text-sm font-bold text-accent hover:underline focus:outline-none focus:ring-2 focus:ring-accent"
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? "Ocultar" : "Mostrar"}
                </button>
              </div>
              {errors.password && <p id="login-password-error" className="text-sm text-danger">{errors.password}</p>}
            </div>

            {failure && <Notice tone={failure === "NO_DISPONIBLE" ? "info" : "danger"}>{failureMessage(failure, testMode)}</Notice>}

            <Button type="submit" size="lg" fullWidth disabled={submitting}>
              {submitting ? "Ingresando…" : "Ingresar"}
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <Link href="/restablecer" className="font-bold text-accent hover:underline">¿Olvidaste tu contraseña?</Link>
            <Link href="/registro" className="font-bold text-accent hover:underline">Crear cuenta</Link>
          </div>

          {testMode && (
            <>
              <div className="my-5 flex items-center gap-3 text-sm text-ink-secondary" aria-hidden>
                <span className="h-px flex-1 bg-line-soft" />
                o
                <span className="h-px flex-1 bg-line-soft" />
              </div>
              <Link href="/pruebas" className={buttonClassName({ variant: "secondary", size: "lg", fullWidth: true })}>
                Entrar a la pantalla de pruebas
              </Link>
              <p className="mt-3 text-center text-xs text-ink-secondary">Solo durante la etapa de pruebas. Los datos se guardan en este navegador.</p>
            </>
          )}
        </Card>

        <Tagline className="mt-10" />
      </section>
      <AxisBand />
    </main>
  );
}

/** Logotipo "G" de Google, con sus colores oficiales (requisito de marca del botón). */
function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 18 18" width="18" height="18" className="mr-2 shrink-0">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}
