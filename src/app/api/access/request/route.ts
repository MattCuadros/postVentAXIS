import { NextResponse } from "next/server";
import { z } from "zod";
import { accessRequestMail, sendMail } from "@/lib/mailer";
import { normalizePhone } from "@/lib/phone";
import { routeSession, sameOrigin } from "@/lib/route-session";
import { isVerificationConfigured } from "@/lib/verification";

export const runtime = "nodejs";
const bodySchema = z.object({ phone: z.string().max(40) });

/**
 * Solicitud de acceso sin código: para cuentas de correo y contraseña (Supabase ya confirmó el
 * correo con su enlace) o, con Google, solo mientras la verificación por código no esté configurada.
 * Guarda el teléfono, avisa al superadministrador y cierra la sesión.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const phone = parsed.success ? normalizePhone(parsed.data.phone) : null;
  if (!phone) return NextResponse.json({ ok: false, reason: "TELEFONO_INVALIDO" }, { status: 400 });

  const { supabase, user } = await routeSession();
  if (!user) return NextResponse.json({ ok: false, reason: "SIN_SESION" }, { status: 401 });
  const passwordAccount = user.app_metadata?.provider === "email";
  if (!passwordAccount && isVerificationConfigured()) return NextResponse.json({ ok: false, reason: "VERIFICACION_REQUERIDA" }, { status: 409 });
  const { data, error } = await supabase.rpc("request_access", { p_phone: phone });
  const saved = data as { status?: string; notify?: boolean; email?: string; name?: string | null; verified?: boolean } | null;
  if (error || saved?.status !== "PENDIENTE") {
    return NextResponse.json({ ok: false, reason: saved?.status ?? "ERROR" }, { status: error ? 502 : 409 });
  }
  if (saved.notify && saved.email) {
    await sendMail(accessRequestMail(saved.name ?? null, saved.email, new URL(request.url).origin, { number: phone, verified: saved.verified === true }));
  }
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
