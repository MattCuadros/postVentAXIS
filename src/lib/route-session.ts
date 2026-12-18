import { cookies } from "next/headers";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";

/** Cliente de Supabase con la sesión de quien llama, y su usuario de Auth validado por el servidor. */
export async function routeSession(): Promise<{ supabase: SupabaseClient; user: User | null }> {
  const store = await cookies();
  const supabase = supabaseServer(() => store.getAll(), (items) => items.forEach(({ name, value, options }) => store.set(name, value, options)));
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user ?? null };
}

/** Solo se aceptan llamadas desde la propia app. */
export function sameOrigin(request: Request): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

/**
 * Reserva un envío de correo para quien llama (límite por hora en la base de datos, migración 0029).
 * Si la base no responde, no se envía.
 */
export async function takeMailSlot(supabase: SupabaseClient, kind: "FEEDBACK" | "INFORME"): Promise<"OK" | "LIMITE" | "ERROR"> {
  const { data, error } = await supabase.rpc("take_mail_slot", { p_kind: kind });
  const status = (data as { status?: string } | null)?.status;
  if (error) return "ERROR";
  return status === "OK" ? "OK" : status === "LIMITE" ? "LIMITE" : "ERROR";
}
