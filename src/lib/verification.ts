import { createHash, randomInt } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isMailConfigured } from "@/lib/mailer";
import { SUPABASE_URL } from "@/lib/supabase/config";

/**
 * Verificación por código enviado al correo (solicitud de acceso y cambio de teléfono). Solo corre en
 * el servidor: necesita la clave service role de Supabase (SUPABASE_SERVICE_ROLE_KEY, nunca
 * NEXT_PUBLIC_) para guardar los códigos donde el navegador no los puede leer, y SMTP para enviarlos.
 */
export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 5;

export type VerificationPurpose = "SOLICITUD" | "TELEFONO";

export function isVerificationConfigured(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) && isMailConfigured();
}

export function supabaseAdmin(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY no está configurada");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Código de 6 dígitos (criptográficamente aleatorio). */
export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Hash del código ligado a quién y para qué se pidió: el mismo código no sirve para otra persona. */
export function hashCode(code: string, authUserId: string, purpose: VerificationPurpose): string {
  return createHash("sha256").update(`${purpose}:${authUserId}:${code.trim()}`).digest("hex");
}

/** "cplaza@axisdc.cl" → "cp***@axisdc.cl", para mostrar a dónde se envió el código. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}***@${domain}`;
}

export function codeMail(email: string, code: string, purpose: VerificationPurpose) {
  return {
    to: [email],
    subject: `Tu código de verificación de PostventAXIS: ${code}`,
    paragraphs: [
      `Tu código de verificación es ${code}.`,
      purpose === "SOLICITUD"
        ? "Ingrésalo en PostventAXIS para confirmar tu correo y tu teléfono y enviar tu solicitud de acceso."
        : "Ingrésalo en PostventAXIS para confirmar el cambio de tu número de teléfono.",
      `Vence en ${CODE_TTL_MINUTES} minutos. Si no lo pediste, ignora este correo.`,
    ],
  };
}
