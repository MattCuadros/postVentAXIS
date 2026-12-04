import { NextResponse } from "next/server";
import { isVerificationConfigured, supabaseAdmin } from "@/lib/verification";

export const runtime = "nodejs";

let markedRequired = false;

/** Si la verificación por código está disponible (SMTP y clave de servidor configurados). */
export async function GET() {
  const enabled = isVerificationConfigured();
  // Con la verificación disponible, la base deja de aceptar cambios de teléfono sin código.
  if (enabled && !markedRequired) {
    const { error } = await supabaseAdmin().from("app_settings").upsert({ key: "phone_verification_required", value: true, updated_at: new Date().toISOString() });
    markedRequired = !error;
  }
  return NextResponse.json({ enabled }, { headers: { "Cache-Control": "no-store" } });
}
