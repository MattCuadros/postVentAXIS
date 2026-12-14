import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { cookies } from "next/headers";
import { users } from "@/mocks/data";
import { isTestMode } from "@/lib/app-mode";
import { readProfile } from "@/lib/google-auth";
import { reportEmailPayloadSchema } from "@/lib/report-email-schema";
import { routeSession } from "@/lib/route-session";

export const runtime = "nodejs";
const MAX_PDF_BYTES = 4 * 1024 * 1024;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const sendsByUser = new Map<string, number[]>();

/**
 * Quién envía: con sesión real, el perfil del directorio validado por Supabase (`session_profile`);
 * sin ella y solo en modo pruebas, un usuario de ejemplo de la cookie simulada. Solo encargado o
 * Coordinador activos.
 */
async function reportSender(): Promise<{ id: string; email: string } | null> {
  const { supabase, user } = await routeSession();
  if (user) {
    const { data, error } = await supabase.rpc("session_profile");
    const profile = error ? null : readProfile(data);
    return profile && profile.active && (profile.role === "ENCARGADO" || profile.role === "ADMIN" || profile.role === "GERENTE") ? { id: profile.id, email: profile.email } : null;
  }
  if (!isTestMode()) return null;
  const cookieStore = await cookies();
  const userId = cookieStore.get("pv_user_id")?.value;
  const role = cookieStore.get("pv_role")?.value;
  const example = users.find((item) => item.id === userId && item.active && item.role === role && (role === "ENCARGADO" || role === "ADMIN" || role === "GERENTE"));
  return example ? { id: example.id, email: example.email } : null;
}

export async function POST(request: Request) {
  const sender = await reportSender();
  if (!sender) return NextResponse.json({ ok: false, reason: "SIN_SESION" }, { status: 401 });
  const userId = sender.id;

  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 }); }
  const parsed = reportEmailPayloadSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });
  const payload = parsed.data;
  // Cualquier dominio, salvo que REPORT_ALLOWED_DOMAINS limite la lista (separada por comas; "*" = todos).
  const domains = (process.env.REPORT_ALLOWED_DOMAINS ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  const anyDomain = domains.length === 0 || domains.includes("*");
  if (!anyDomain && payload.to.some((email) => !domains.includes(email.slice(email.lastIndexOf("@") + 1).toLowerCase()))) {
    return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });
  }
  const pdf = Buffer.from(payload.attachment.content, "base64");
  if (pdf.byteLength > MAX_PDF_BYTES || pdf.subarray(0, 4).toString() !== "%PDF") return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });
  const now = Date.now();
  const recent = (sendsByUser.get(userId) ?? []).filter((sentAt) => now - sentAt < RATE_WINDOW_MS);
  if (recent.length >= 10) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 429 });

  const { REPORT_SMTP_HOST, REPORT_SMTP_USER, REPORT_SMTP_PASS, REPORT_FROM } = process.env;
  if (!REPORT_SMTP_HOST || !REPORT_SMTP_USER || !REPORT_SMTP_PASS || !REPORT_FROM) {
    return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });
  }
  sendsByUser.set(userId, [...recent, now]);
  try {
    const transport = nodemailer.createTransport({ host: REPORT_SMTP_HOST, port: Number(process.env.REPORT_SMTP_PORT ?? 587), secure: process.env.REPORT_SMTP_SECURE === "true", auth: { user: REPORT_SMTP_USER, pass: REPORT_SMTP_PASS } });
    await transport.sendMail({ from: REPORT_FROM, to: payload.to, replyTo: sender.email, subject: payload.subject, text: payload.text, attachments: [{ filename: payload.attachment.filename, content: pdf, contentType: "application/pdf" }] });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, reason: "ERROR_RED" }, { status: 502 });
  }
}
