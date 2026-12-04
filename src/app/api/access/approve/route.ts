import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { accessApprovedMail, isMailConfigured, sendMail } from "@/lib/mailer";
import { supabaseServer } from "@/lib/supabase/server";

export const runtime = "nodejs";

const bodySchema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

/**
 * Cierra como aprobada la solicitud de acceso de `email` y le avisa por correo que ya puede entrar.
 * La base de datos exige que quien llama sea superadministrador y que el correo ya esté activo en el
 * directorio; así no se puede usar para enviar correos arbitrarios.
 */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, reason: "RECHAZADO" }, { status: 400 });

  const store = await cookies();
  const supabase = supabaseServer(() => store.getAll(), (items) => items.forEach(({ name, value, options }) => store.set(name, value, options)));
  const { data, error } = await supabase.rpc("resolve_access_request", { p_email: parsed.data.email, p_status: "APROBADA" });
  const result = data as { status?: string; email?: string; name?: string | null } | null;
  if (error || result?.status !== "OK" || !result.email) {
    return NextResponse.json({ ok: false, reason: result?.status ?? "ERROR" }, { status: error ? 502 : 409 });
  }
  const emailed = await sendMail(accessApprovedMail(result.name ?? null, result.email, new URL(request.url).origin));
  return NextResponse.json({ ok: true, emailed, mailConfigured: isMailConfigured() });
}
