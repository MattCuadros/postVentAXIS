import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readLinkResult, type GoogleLoginError } from "@/lib/google-auth";
import { ROLE_HOME } from "@/lib/role-home";
import { supabaseServer } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Vuelta desde Google (flujo PKCE de Supabase Auth): cambia el código por la sesión y pide a la
 * base de datos vincular la cuenta con el directorio (`link_google_user`, que exige identidad de
 * Google verificada, dominio permitido y usuario activo). Si no corresponde, cierra la sesión.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (error: GoogleLoginError) => NextResponse.redirect(new URL(`/login?error=${error}`, url.origin));
  const code = url.searchParams.get("code");
  // origen=registro: enlace para confirmar el correo de una cuenta nueva; origen=clave: enlace para
  // crear una nueva contraseña. Si el enlace se abre en otro navegador no hay cómo cambiar el código
  // (PKCE), pero Supabase ya confirmó el correo: se pide ingresar con la contraseña.
  const origin = url.searchParams.get("origen");
  const linkFailed = () =>
    origin === "registro"
      ? NextResponse.redirect(new URL("/login?aviso=CORREO_CONFIRMADO", url.origin))
      : origin === "clave"
        ? NextResponse.redirect(new URL("/restablecer?error=ENLACE", url.origin))
        : null;
  if (!code) return linkFailed() ?? fail(url.searchParams.has("error") ? "CANCELADO" : "ERROR");

  const store = await cookies();
  const supabase = supabaseServer(
    () => store.getAll(),
    (items) => items.forEach(({ name, value, options }) => store.set(name, value, options)),
  );

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) return linkFailed() ?? fail("ERROR");
  if (origin === "clave") return NextResponse.redirect(new URL("/restablecer?paso=nueva", url.origin));

  const { data, error } = await supabase.rpc("link_google_user");
  const result = error ? ({ ok: false, error: "ERROR" } as const) : readLinkResult(data);
  if (!result.ok) {
    // Cuenta de Axis que aún no está en el directorio: completa su solicitud (teléfono y código)
    // en /solicitud, con la sesión de Google abierta. Si ya la envió o fue rechazada, se le informa.
    if (result.error === "NO_REGISTRADO") {
      const { data: request } = await supabase.rpc("request_access");
      const current = request as { status?: string; phone?: string | null } | null;
      if (current?.status === "NUEVA" || (current?.status === "PENDIENTE" && !current.phone)) {
        return NextResponse.redirect(new URL("/solicitud", url.origin));
      }
      await supabase.auth.signOut();
      return fail(current?.status === "PENDIENTE" ? "SOLICITUD" : current?.status === "RECHAZADA" ? "RECHAZADA" : "NO_REGISTRADO");
    }
    await supabase.auth.signOut();
    return fail(result.error);
  }
  // Directo a la sección del perfil (sin pasar por /auth/listo): el servidor ya validó quién es y
  // deja las cookies de sesión que usa la app; los datos se cargan una sola vez al abrir la sección.
  const response = NextResponse.redirect(new URL(ROLE_HOME[result.role], url.origin));
  const options = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };
  response.cookies.set("pv_user_id", result.userId, options);
  response.cookies.set("pv_role", result.role, options);
  return response;
}
