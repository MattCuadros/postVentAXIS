import { NextResponse } from "next/server";
import { readProfile } from "@/lib/google-auth";
import { feedbackMail, feedbackRecipients, feedbackSchema, MAX_SCREENSHOT_BYTES } from "@/lib/help";
import { isMailConfigured, sendMail } from "@/lib/mailer";
import { routeSession, sameOrigin, takeMailSlot } from "@/lib/route-session";
import { ROLE_LABEL } from "@/lib/user-import";
import type { User } from "@/types/domain";

export const runtime = "nodejs";

/**
 * Quién envía: solo un perfil activo del directorio con sesión real. Los usuarios de ejemplo de la
 * pantalla de pruebas no envían correos desde el servidor (su cookie la puede fabricar cualquiera):
 * reciben NO_DISPONIBLE y la interfaz abre el correo de la persona con el mensaje listo.
 */
async function feedbackSender(): Promise<{ sender: User; supabase: Awaited<ReturnType<typeof routeSession>>["supabase"] } | null> {
  const { supabase, user } = await routeSession();
  if (!user) return null;
  const { data, error } = await supabase.rpc("session_profile");
  const profile = error ? null : readProfile(data);
  return profile?.active ? { sender: profile, supabase } : null;
}

/** Propuestas de mejora y reportes de error: llegan por correo a FEEDBACK_EMAIL (por defecto, Matías). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 403 });
  const session = await feedbackSender();
  if (!session) return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });
  const { sender, supabase } = session;
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 }); }
  const parsed = feedbackSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });
  const input = parsed.data;
  if (!isMailConfigured()) return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });

  const slot = await takeMailSlot(supabase, "FEEDBACK");
  if (slot === "LIMITE") return NextResponse.json({ ok: false, reason: "LIMITE" }, { status: 429 });
  if (slot === "ERROR") return NextResponse.json({ ok: false, reason: "ERROR_RED" }, { status: 502 });

  const attachments = [];
  if (input.screenshot) {
    const [, type, data] = input.screenshot.match(/^data:image\/(jpeg|png);base64,(.+)$/)!;
    const content = Buffer.from(data, "base64");
    if (content.byteLength > MAX_SCREENSHOT_BYTES) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });
    attachments.push({ filename: `captura.${type === "png" ? "png" : "jpg"}`, content, contentType: `image/${type}` });
  }
  const mail = feedbackMail(input, { name: sender.name, email: sender.email, roleLabel: ROLE_LABEL[sender.role] });
  const sent = await sendMail({ to: feedbackRecipients(), replyTo: sender.email, ...mail, attachments });
  return sent ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, reason: "ERROR_RED" }, { status: 502 });
}
