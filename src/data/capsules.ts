import { hasGoogleSession } from "@/data/google-auth";
import { parseCapsule, parseProgressByUser, type TrainingCapsule, type UserOnboardingProgress } from "@/lib/capsules";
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

/** Ids de las cápsulas que esta persona ya vio. null si no se pudo leer. */
export async function listSeenCapsules(userId: string): Promise<Set<string> | null> {
  if (!hasGoogleSession()) return null;
  try {
    const { data, error } = await supabaseBrowser().from("capsule_progress").select("capsule_id").eq("user_id", userId);
    if (error) return null;
    return new Set((data ?? []).map((row) => String((row as { capsule_id: unknown }).capsule_id)));
  } catch {
    return null;
  }
}

/** Registra que la persona vio la cápsula (la base revisa que sea de su perfil). */
export async function markCapsuleSeen(capsuleId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseBrowser().rpc("mark_capsule_seen", { p_capsule: capsuleId });
    return !error && (data as { status?: string } | null)?.status === "OK";
  } catch {
    return false;
  }
}

/**
 * URLs temporales (1 hora) de varios archivos en una sola consulta: portadas y videos. Firmar un
 * video no lo descarga; el navegador lo pide recién al reproducir. Las que fallan quedan fuera.
 */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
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

/** URL temporal (1 hora) de un video, para cuando la del listado ya venció. */
export async function videoUrl(path: string): Promise<string | null> {
  try {
    const { data, error } = await supabaseBrowser().storage.from(CAPSULES_BUCKET).createSignedUrl(path, URL_SECONDS);
    return error ? null : data.signedUrl;
  } catch {
    return null;
  }
}

/**
 * Avance del Onboarding de todas las personas (solo el Coordinador; a otros perfiles la base les
 * responde vacío). null si no hay sesión real o no se pudo leer.
 */
export async function listOnboardingProgressByUser(): Promise<Map<string, UserOnboardingProgress> | null> {
  if (!hasGoogleSession()) return null;
  try {
    const { data, error } = await supabaseBrowser().rpc("onboarding_progress_by_user");
    if (error) return null;
    return parseProgressByUser(data);
  } catch {
    return null;
  }
}

/**
 * Avisa cuando alguien marca una cápsula como vista (Supabase Realtime sobre `capsule_progress`;
 * la RLS deja que el Coordinador reciba los avances de todos). Devuelve la función para dejar de
 * escuchar. Si Realtime no está disponible, no avisa: quien la usa también relee cada cierto tiempo.
 */
export function subscribeOnboardingProgress(onChange: () => void): () => void {
  if (!hasGoogleSession()) return () => {};
  try {
    const client = supabaseBrowser();
    const channel = client
      .channel(`avance-onboarding-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "capsule_progress" }, () => onChange())
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  } catch {
    return () => {};
  }
}
