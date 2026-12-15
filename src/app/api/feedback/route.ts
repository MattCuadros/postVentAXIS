import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { users } from "@/mocks/data";
import { isTestMode } from "@/lib/app-mode";
import { readProfile } from "@/lib/google-auth";
import { feedbackMail, feedbackRecipients, feedbackSchema, MAX_SCREENSHOT_BYTES } from "@/lib/help";
import { isMailConfigured, sendMail } from "@/lib/mailer";
import { routeSession, sameOrigin } from "@/lib/route-session";
import { ROLE_LABEL } from "@/lib/user-import";
import type { User } from "@/types/domain";

export const runtime = "nodejs";
const RATE_WINDOW_MS = 60 * 60 * 1000;
const sendsByUser = new Map<string, number[]>();

/** Quién envía: perfil activo del directorio (sesión real) o, solo en modo pruebas, el usuario de ejemplo. */
async function feedbackSender(): Promise<User | null> {
  const { supabase, user } = await routeSession();
  if (user) {
    const { data, error } = await supabase.rpc("session_profile");
    const profile = error ? null : readProfile(data);
    return profile?.active ? profile : null;
  }
  if (!isTestMode()) return null;
  const store = await cookies();
  const userId = store.get("pv_user_id")?.value;
  return users.find((item) => item.id === userId && item.active) ?? null;
}

/** Propuestas de mejora y reportes de error: llegan por correo a FEEDBACK_EMAIL (por defecto, Matías). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 403 });
  const sender = await feedbackSender();
  if (!sender) return NextResponse.json({ ok: false, reason: "SIN_SESION" }, { status: 401 });
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 }); }
  const parsed = feedbackSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });
  const input = parsed.data;
  if (!isMailConfigured()) return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });

  const now = Date.now();
  const recent = (sendsByUser.get(sender.id) ?? []).filter((sentAt) => now - sentAt < RATE_WINDOW_MS);
  if (recent.length >= 10) return NextResponse.json({ ok: false, reason: "LIMITE" }, { status: 429 });
  sendsByUser.set(sender.id, [...recent, now]);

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
