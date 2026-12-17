import { hasGoogleSession } from "@/data/google-auth";
import { parseCapsule, type TrainingCapsule } from "@/lib/capsules";
import { supabaseBrowser } from "@/lib/supabase/browser";

/**
 * Único adaptador de las cápsulas de capacitación. Viven en Supabase (tabla `training_capsules` y
 * bucket privado `capsulas`); la base decide qué cápsulas puede ver cada perfil.
 */
export const CAPSULES_BUCKET = "capsulas";
const URL_SECONDS = 3600;

export type CapsuleList = { status: "ok"; capsules: TrainingCapsule[] } | { status: "sin-sesion" } | { status: "error" };

/** Sin sesión de Google (sesiones de ejemplo) no hay cápsulas: los videos viven solo en Supabase. */
export async function listCapsules(): Promise<CapsuleList> {
  if (!hasGoogleSession()) return { status: "sin-sesion" };
  try {
    const { data, error } = await supabaseBrowser()
      .from("training_capsules")
      .select("id, stage, position, title, roles, video_path, poster_path, duration_seconds")
      .eq("active", true)
      .order("stage")
      .order("position");
    if (error) return { status: "error" };
    return { status: "ok", capsules: (data ?? []).map(parseCapsule).filter((capsule): capsule is TrainingCapsule => capsule !== null) };
  } catch {
    return { status: "error" };
  }
}

/** Portadas de una vez (una sola consulta). Las que no se pudieron firmar quedan fuera. */
export async function posterUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  try {
    const { data, error } = await supabaseBrowser().storage.from(CAPSULES_BUCKET).createSignedUrls(paths, URL_SECONDS);
    if (error || !data) return {};
    const urls: Record<string, string> = {};
    for (const item of data) if (item.path && item.signedUrl && !item.error) urls[item.path] = item.signedUrl;
    return urls;
  } catch {
    return {};
  }
}

/** URL temporal (1 hora) del video; se pide recién cuando la persona aprieta reproducir. */
export async function videoUrl(path: string): Promise<string | null> {
  try {
    const { data, error } = await supabaseBrowser().storage.from(CAPSULES_BUCKET).createSignedUrl(path, URL_SECONDS);
    return error ? null : data.signedUrl;
  } catch {
    return null;
  }
}
