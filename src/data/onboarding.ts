import { parseProgress, type OnboardingProgress } from "@/lib/onboarding";
import { supabaseBrowser } from "@/lib/supabase/browser";

/**
 * Único adaptador del avance del recorrido guiado. Con sesión real se guarda en Supabase
 * (users.onboarding, migración 0028) para que no se repita en otro equipo; en la pantalla de
 * pruebas, o si el servidor no responde, queda en este navegador.
 */
const localKey = (userId: string) => `postventaxis:recorrido:${userId}`;

function readLocal(userId: string): OnboardingProgress | null {
  try {
    const raw = window.localStorage.getItem(localKey(userId));
    return raw ? parseProgress(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocal(userId: string, progress: OnboardingProgress): void {
  try {
    window.localStorage.setItem(localKey(userId), JSON.stringify(progress));
  } catch {
    // Navegador sin almacenamiento: el recorrido vale solo para esta visita.
  }
}

export async function loadOnboarding(userId: string, realSession: boolean): Promise<OnboardingProgress | null> {
  const local = readLocal(userId);
  if (!realSession) return local;
  try {
    const { data, error } = await supabaseBrowser().rpc("my_onboarding");
    if (error) return local;
    const remote = parseProgress(data);
    // Lo guardado en el servidor manda; si nunca se guardó ahí, se respeta lo de este navegador.
    return remote ?? local;
  } catch {
    return local;
  }
}

export async function saveOnboarding(userId: string, realSession: boolean, progress: OnboardingProgress): Promise<void> {
  writeLocal(userId, progress);
  if (!realSession) return;
  try {
    await supabaseBrowser().rpc("save_my_onboarding", { p: progress });
  } catch {
    // Sin red: queda en este navegador y se vuelve a enviar con el próximo cambio.
  }
}
