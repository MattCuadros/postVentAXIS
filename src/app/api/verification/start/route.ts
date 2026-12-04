import { NextResponse } from "next/server";
import { z } from "zod";
import { sendMail } from "@/lib/mailer";
import { normalizePhone } from "@/lib/phone";
import { routeSession, sameOrigin } from "@/lib/route-session";
import { CODE_TTL_MINUTES, codeMail, generateCode, hashCode, isVerificationConfigured, maskEmail, MAX_CODES_PER_HOUR, supabaseAdmin } from "@/lib/verification";

export const runtime = "nodejs";
const bodySchema = z.object({ purpose: z.enum(["SOLICITUD", "TELEFONO"]), phone: z.string().max(40) });

/** Envía un código al correo de la sesión para confirmar una solicitud de acceso o un cambio de teléfono. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 403 });
  if (!isVerificationConfigured()) return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return NextResponse.json({ ok: false, reason: "TELEFONO_INVALIDO" }, { status: 400 });
  const { purpose } = parsed.data;

  const { supabase, user } = await routeSession();
  if (!user?.email) return NextResponse.json({ ok: false, reason: "SIN_SESION" }, { status: 401 });
  if (purpose === "SOLICITUD") {
    const { data } = await supabase.rpc("request_access");
    const status = (data as { status?: string } | null)?.status;
    if (status !== "NUEVA" && status !== "PENDIENTE") return NextResponse.json({ ok: false, reason: status ?? "ERROR" }, { status: 409 });
  } else {
    const { data } = await supabase.rpc("session_profile");
    if (!data) return NextResponse.json({ ok: false, reason: "SIN_SESION" }, { status: 401 });
  }

  const admin = supabaseAdmin();
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin.from("verification_codes").select("id", { count: "exact", head: true }).eq("auth_user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= MAX_CODES_PER_HOUR) return NextResponse.json({ ok: false, reason: "DEMASIADOS_INTENTOS" }, { status: 429 });

  const code = generateCode();
  const { error } = await admin.from("verification_codes").insert({
    auth_user_id: user.id,
    purpose,
    email: user.email.toLowerCase(),
    phone,
    code_hash: hashCode(code, user.id, purpose),
    expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000).toISOString(),
  });
  if (error) return NextResponse.json({ ok: false, reason: "ERROR" }, { status: 502 });
  const sent = await sendMail(codeMail(user.email, code, purpose));
  if (!sent) return NextResponse.json({ ok: false, reason: "CORREO" }, { status: 502 });
  return NextResponse.json({ ok: true, sentTo: maskEmail(user.email), phone });
}
