"use client";

import { useCallback, useEffect, useState } from "react";
import { listCapsules, listSeenCapsules, markCapsuleSeen } from "@/data/capsules";
import { useSession } from "@/data/session-context";
import { CAPSULE_ROLES, capsulesFor, onboardingProgress, type OnboardingProgressSummary, type TrainingCapsule } from "@/lib/capsules";

/**
 * Cápsulas del Onboarding y avance de quien ingresó, compartido por el banner, el menú Ayuda y la
 * pantalla del Onboarding: se lee una vez por persona y se avisa a todos cuando cambia.
 */
const CHANGED_EVENT = "postventaxis:onboarding-avance";

type Loaded = { capsules: TrainingCapsule[]; seen: Set<string> };
export type OnboardingCapsulesState =
  | { status: "cargando" }
  | { status: "sin-sesion" }
  | { status: "error" }
  | ({ status: "lista"; progress: OnboardingProgressSummary } & Loaded);

let cache: { userId: string; promise: Promise<OnboardingCapsulesState> } | null = null;

async function load(userId: string): Promise<OnboardingCapsulesState> {
  const list = await listCapsules();
  if (list.status !== "ok") return list;
  // Sin avance legible se muestra todo como pendiente: mejor repetir una cápsula que darla por vista.
  const seen = (await listSeenCapsules(userId)) ?? new Set<string>();
  return { status: "lista", capsules: list.capsules, seen, progress: { seen: 0, total: 0, percent: 0, complete: false } };
}

function loadCached(userId: string): Promise<OnboardingCapsulesState> {
  if (!cache || cache.userId !== userId) cache = { userId, promise: load(userId) };
  return cache.promise;
}

export function useOnboardingCapsules() {
  const { realUser } = useSession();
  const userId = realUser?.id ?? null;
  const role = realUser?.role ?? null;
  const enabled = role !== null && CAPSULE_ROLES.includes(role);
  const [state, setState] = useState<OnboardingCapsulesState>({ status: "cargando" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onChange = () => setVersion((value) => value + 1);
    window.addEventListener(CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CHANGED_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!enabled || userId === null || role === null) return;
    let cancelled = false;
    void loadCached(userId).then((result) => {
      if (cancelled) return;
      if (result.status !== "lista") return setState(result);
      // El avance cuenta solo las cápsulas del perfil real de quien ingresó.
      const own = capsulesFor(result.capsules, role);
      setState({ ...result, progress: onboardingProgress(own, result.seen) });
    });
    return () => { cancelled = true; };
  }, [enabled, userId, role, version]);

  const markSeen = useCallback(async (capsuleId: string) => {
    if (userId === null || !cache || cache.userId !== userId) return;
    const current = await cache.promise;
    if (current.status !== "lista" || current.seen.has(capsuleId)) return;
    if (!(await markCapsuleSeen(capsuleId))) return;
    current.seen.add(capsuleId);
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }, [userId]);

  return { enabled, state, markSeen };
}
