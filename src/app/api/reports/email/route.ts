import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readProfile } from "@/lib/google-auth";
import { reportEmailPayloadSchema } from "@/lib/report-email-schema";
import { routeSession, sameOrigin, takeMailSlot } from "@/lib/route-session";

export const runtime = "nodejs";
const MAX_PDF_BYTES = 4 * 1024 * 1024;

/**
 * Quién envía: solo Jefe PostVenta, Coordinador o Gerente activos con sesión real (perfil validado
 * por Supabase con `session_profile`). Sin sesión real (pantalla de pruebas) no se envía nada desde
 * el servidor: la cookie de un usuario de ejemplo la puede fabricar cualquiera, y esta ruta manda
 * correos a destinatarios libres. Responde NO_DISPONIBLE y la interfaz descarga el PDF y abre mailto:.
 */
async function reportSender(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("session_profile");
  const profile = error ? null : readProfile(data);
  return profile && profile.active && (profile.role === "ENCARGADO" || profile.role === "ADMIN" || profile.role === "GERENTE") ? { email: profile.email, supabase } : null;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 403 });
  const { supabase, user } = await routeSession();
  if (!user) return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });
  const sender = await reportSender(supabase);
  if (!sender) return NextResponse.json({ ok: false, reason: "SIN_SESION" }, { status: 401 });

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

  const { REPORT_SMTP_HOST, REPORT_SMTP_USER, REPORT_SMTP_PASS, REPORT_FROM } = process.env;
  if (!REPORT_SMTP_HOST || !REPORT_SMTP_USER || !REPORT_SMTP_PASS || !REPORT_FROM) {
    return NextResponse.json({ ok: false, reason: "NO_DISPONIBLE" }, { status: 503 });
  }
  const slot = await takeMailSlot(sender.supabase, "INFORME");
  if (slot === "LIMITE") return NextResponse.json({ ok: false, reason: "LIMITE" }, { status: 429 });
  if (slot === "ERROR") return NextResponse.json({ ok: false, reason: "ERROR_RED" }, { status: 502 });
  try {
    const transport = nodemailer.createTransport({ host: REPORT_SMTP_HOST, port: Number(process.env.REPORT_SMTP_PORT ?? 587), secure: process.env.REPORT_SMTP_SECURE === "true", auth: { user: REPORT_SMTP_USER, pass: REPORT_SMTP_PASS } });
    await transport.sendMail({ from: REPORT_FROM, to: payload.to, replyTo: sender.email, subject: payload.subject, text: payload.text, attachments: [{ filename: payload.attachment.filename, content: pdf, contentType: "application/pdf" }] });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, reason: "ERROR_RED" }, { status: 502 });
  }
}
