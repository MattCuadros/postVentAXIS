import { readLinkResult } from "@/lib/google-auth";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { isGoogleLoginConfigured } from "@/lib/supabase/config";

/** Motivos por los que un ingreso con correo y contraseña no abre la sesión. */
export type SignInFailure =
  | "CREDENCIALES_INVALIDAS"
  | "NO_CONFIRMADO"
  | "SOLICITUD"
  | "RECHAZADA"
  | "INACTIVO"
  | "NO_DISPONIBLE"
  | "LIMITE"
  | "ERROR_RED";

/** `next`: a dónde seguir (`/auth/listo` abre la sesión; `/solicitud` completa la solicitud de acceso). */
export type SignInResult = { ok: true; next: string } | { ok: false; reason: SignInFailure };

export type SignUpFailure = "NO_DISPONIBLE" | "CLAVE_DEBIL" | "LIMITE" | "ERROR_RED";
export type SignUpResult = { ok: true } | { ok: false; reason: SignUpFailure };

/**
 * Punto único de integración del ingreso con correo y contraseña (Supabase Auth).
 *
 * Regla: la contraseña no se persiste (ni localStorage, ni datos semilla, ni "claves de demo") y no
 * se escribe en consola. Solo este archivo la recibe y la entrega directo a Supabase Auth por HTTPS.
 * Quién entra lo decide la base de datos (`link_google_user`): correo confirmado y usuario activo en
 * el directorio; si aún no está, la persona deja su solicitud en `/solicitud`.
 */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  if (!isGoogleLoginConfigured()) return { ok: false, reason: "NO_DISPONIBLE" };
  const supabase = supabaseBrowser();
  const { error } = await supabase.auth.signInWithPassword({ email, password }).catch(() => ({ error: { code: "network" } as { code?: string; status?: number } }));
  if (error) return { ok: false, reason: authFailure(error) };
  return continueSignedIn();
}

/**
 * Con una sesión de Supabase recién abierta (contraseña o nueva contraseña), decide el destino:
 * la app si está en el directorio, `/solicitud` si aún debe pedir acceso, o el motivo del rechazo.
 */
export async function continueSignedIn(): Promise<SignInResult> {
  const supabase = supabaseBrowser();
  const { data, error } = await supabase.rpc("link_google_user");
  if (error) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { ok: false, reason: "ERROR_RED" };
  }
  const link = readLinkResult(data);
  if (link.ok) return { ok: true, next: "/auth/listo" };
  if (link.error === "NO_REGISTRADO") {
    const { data: request } = await supabase.rpc("request_access");
    const current = request as { status?: string; phone?: string | null } | null;
    if (current?.status === "NUEVA" || (current?.status === "PENDIENTE" && !current.phone)) return { ok: true, next: "/solicitud" };
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { ok: false, reason: current?.status === "RECHAZADA" ? "RECHAZADA" : "SOLICITUD" };
  }
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  if (link.error === "INACTIVO") return { ok: false, reason: "INACTIVO" };
  // SIN_GOOGLE con contraseña = el correo aún no fue confirmado.
  return { ok: false, reason: link.error === "SIN_GOOGLE" ? "NO_CONFIRMADO" : "ERROR_RED" };
}

/**
 * Crea la cuenta y Supabase envía el enlace de confirmación al correo. La respuesta es la misma
 * exista o no el correo (no se revela quién tiene cuenta). El teléfono viaja como dato de la cuenta
 * y se propone en la solicitud de acceso.
 */
export async function signUpWithPassword(input: { name: string; email: string; phone: string; password: string }): Promise<SignUpResult> {
  if (!isGoogleLoginConfigured()) return { ok: false, reason: "NO_DISPONIBLE" };
  const { error } = await supabaseBrowser()
    .auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { full_name: input.name, phone: input.phone },
        emailRedirectTo: `${window.location.origin}/auth/callback?origen=registro`,
      },
    })
    .catch(() => ({ error: { code: "network" } as { code?: string; status?: number } }));
  if (!error) return { ok: true };
  if (error.code === "weak_password") return { ok: false, reason: "CLAVE_DEBIL" };
  if (error.code === "user_already_exists" || error.code === "email_exists") return { ok: true };
  return { ok: false, reason: authFailure(error) === "LIMITE" ? "LIMITE" : "ERROR_RED" };
}

/** Envía el enlace para crear una nueva contraseña. Responde igual exista o no la cuenta. */
export async function requestPasswordReset(email: string): Promise<{ ok: true } | { ok: false; reason: "NO_DISPONIBLE" | "LIMITE" | "ERROR_RED" }> {
  if (!isGoogleLoginConfigured()) return { ok: false, reason: "NO_DISPONIBLE" };
  const { error } = await supabaseBrowser()
    .auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?origen=clave` })
    .catch(() => ({ error: { code: "network" } as { code?: string; status?: number } }));
  if (!error) return { ok: true };
  return { ok: false, reason: authFailure(error) === "LIMITE" ? "LIMITE" : "ERROR_RED" };
}

/** Guarda la nueva contraseña de la sesión abierta por el enlace de recuperación. */
export async function updatePassword(password: string): Promise<{ ok: true } | { ok: false; reason: "CLAVE_DEBIL" | "MISMA_CLAVE" | "SIN_SESION" | "ERROR_RED" }> {
  const { error } = await supabaseBrowser()
    .auth.updateUser({ password })
    .catch(() => ({ error: { code: "network" } as { code?: string; status?: number } }));
  if (!error) return { ok: true };
  if (error.code === "weak_password") return { ok: false, reason: "CLAVE_DEBIL" };
  if (error.code === "same_password") return { ok: false, reason: "MISMA_CLAVE" };
  if (error.code === "session_not_found" || error.code === "no_authorization" || error.status === 401) return { ok: false, reason: "SIN_SESION" };
  return { ok: false, reason: "ERROR_RED" };
}

/** Traduce el error de Supabase Auth a un motivo de la app (sin detalles técnicos). */
export function authFailure(error: { code?: string; status?: number }): "CREDENCIALES_INVALIDAS" | "NO_CONFIRMADO" | "LIMITE" | "ERROR_RED" {
  switch (error.code) {
    case "invalid_credentials":
      return "CREDENCIALES_INVALIDAS";
    case "email_not_confirmed":
      return "NO_CONFIRMADO";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "LIMITE";
  }
  if (error.status === 429) return "LIMITE";
  if (error.status === 400) return "CREDENCIALES_INVALIDAS";
  return "ERROR_RED";
}
