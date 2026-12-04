import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { accessRequestMail, sendMail } from "@/lib/mailer";
import { routeSession, sameOrigin } from "@/lib/route-session";
import { hashCode, isVerificationConfigured, MAX_ATTEMPTS, supabaseAdmin } from "@/lib/verification";

export const runtime = "nodejs";
const bodySchema = z.object({ purpose: z.enum(["SOLICITUD", "TELEFONO"]), code: z.string().trim().regex(/^\d{6}$/) });

/**
 * Confirma el código. SOLICITUD: deja la solicitud con el teléfono verificado, avisa al
 * superadministrador y cierra la sesión de Google. TELEFONO: cambia el teléfono en el directorio.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 403 });
  if (!isVerificationConfigured()) return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, reason: "INCORRECTO" }, { status: 400 });
  const { purpose, code } = parsed.data;

  const { supabase, user } = await routeSession();
  if (!user?.email) return NextResponse.json({ ok: false, reason: "SIN_SESION" }, { status: 401 });

  const admin = supabaseAdmin();
  const { data: row } = await admin.from("verification_codes")
    .select("id, phone, code_hash, expires_at, attempts")
    .eq("auth_user_id", user.id).eq("purpose", purpose).is("consumed_at", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return NextResponse.json({ ok: false, reason: "VENCIDO" }, { status: 410 });
  if (row.attempts >= MAX_ATTEMPTS) return NextResponse.json({ ok: false, reason: "DEMASIADOS_INTENTOS" }, { status: 429 });

  const expected = Buffer.from(row.code_hash, "hex");
  const given = Buffer.from(hashCode(code, user.id, purpose), "hex");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await admin.from("verification_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    return NextResponse.json({ ok: false, reason: "INCORRECTO", remaining: MAX_ATTEMPTS - row.attempts - 1 }, { status: 400 });
  }
  await admin.from("verification_codes").update({ consumed_at: new Date().toISOString() }).eq("id", row.id);

  if (purpose === "TELEFONO") {
    const { data: updated, error } = await admin.from("users").update({ phone: row.phone }).eq("auth_user_id", user.id).eq("active", true).select("id");
    if (error || !updated?.length) return NextResponse.json({ ok: false, reason: "ERROR" }, { status: 502 });
    return NextResponse.json({ ok: true, phone: row.phone });
  }

  const { data, error } = await supabase.rpc("request_access", { p_phone: row.phone });
  const saved = data as { status?: string; notify?: boolean; email?: string; name?: string | null } | null;
  if (error || saved?.status !== "PENDIENTE") return NextResponse.json({ ok: false, reason: saved?.status ?? "ERROR" }, { status: 409 });
  await admin.from("access_requests").update({ verified_at: new Date().toISOString() }).eq("auth_user_id", user.id).eq("phone", row.phone);
  if (saved.notify && saved.email) {
    await sendMail(accessRequestMail(saved.name ?? null, saved.email, new URL(request.url).origin, { number: row.phone, verified: true }));
  }
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
