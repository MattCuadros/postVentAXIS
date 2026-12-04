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
