import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readLinkResult, type GoogleLoginError } from "@/lib/google-auth";
import { accessRequestMail, sendMail } from "@/lib/mailer";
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
  if (!code) return fail(url.searchParams.has("error") ? "CANCELADO" : "ERROR");

  const store = await cookies();
  const supabase = supabaseServer(
    () => store.getAll(),
    (items) => items.forEach(({ name, value, options }) => store.set(name, value, options)),
  );

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) return fail("ERROR");

  const { data, error } = await supabase.rpc("link_google_user");
  const result = error ? ({ ok: false, error: "ERROR" } as const) : readLinkResult(data);
  if (!result.ok) {
    // Cuenta de Axis que aún no está en el directorio: queda su solicitud y se avisa al superadministrador.
    if (result.error === "NO_REGISTRADO") {
      const { data: request } = await supabase.rpc("request_access");
      const saved = request as { status?: string; notify?: boolean; email?: string; name?: string | null } | null;
      if (saved?.notify && saved.email) await sendMail(accessRequestMail(saved.name ?? null, saved.email, url.origin));
      await supabase.auth.signOut();
      return fail(saved?.status === "PENDIENTE" ? "SOLICITUD" : saved?.status === "RECHAZADA" ? "RECHAZADA" : "NO_REGISTRADO");
    }
    await supabase.auth.signOut();
    return fail(result.error);
  }
  return NextResponse.redirect(new URL("/auth/listo", url.origin));
}
