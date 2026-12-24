import type { Role } from "@/types/domain";

/**
 * Cápsulas de capacitación grabadas con Sixa (migración 0029). La tabla `training_capsules` define
 * quién ve cada una; aquí solo vive la lógica pura para mostrarlas.
 */
export interface TrainingCapsule {
  id: string;
  stage: number;
  position: number;
  title: string;
  roles: Role[];
  videoPath: string;
  posterPath: string | null;
  durationSeconds: number | null;
}

/** Perfiles que tienen Onboarding con cápsulas (todos menos el Administrador de obra). */
export const CAPSULE_ROLES: readonly Role[] = ["ADMIN", "ENCARGADO", "PROPIETARIO", "GERENTE", "SUPERVISOR", "ADMIN_OBRA"];

export const STAGE_LABEL: Record<number, string> = {
  1: "Etapa 1 · Jefe PostVenta",
  2: "Etapa 2 · Coordinador",
  3: "Etapa 3 · Propietario o administrador",
  4: "Etapa 4 · Gerente",
  5: "Etapa 5 · Encargado de postventa",
  6: "Etapa 6 · Administrador de obra",
};

export function stageLabel(stage: number): string {
  return STAGE_LABEL[stage] ?? `Etapa ${stage}`;
}

/** Fila de Supabase a cápsula. Devuelve null si falta algo esencial. */
export function parseCapsule(row: unknown): TrainingCapsule | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.title !== "string" || typeof r.video_path !== "string") return null;
  const stage = Number(r.stage);
  const position = Number(r.position);
  if (!Number.isInteger(stage) || !Number.isInteger(position)) return null;
  const duration = r.duration_seconds == null ? null : Number(r.duration_seconds);
  return {
    id: r.id,
    stage,
    position,
    title: r.title,
    roles: Array.isArray(r.roles) ? (r.roles.filter((role) => typeof role === "string") as Role[]) : [],
    videoPath: r.video_path,
    posterPath: typeof r.poster_path === "string" && r.poster_path ? r.poster_path : null,
    durationSeconds: duration !== null && Number.isFinite(duration) && duration > 0 ? Math.round(duration) : null,
  };
}

/**
 * Cápsulas que corresponden al perfil con que se mira la pantalla. La base ya filtra por el perfil
 * real; esto además respeta «Ver como» (un Coordinador viendo como Jefe PostVenta ve solo lo suyo).
 */
export function capsulesFor(capsules: TrainingCapsule[], role: Role): TrainingCapsule[] {
  return capsules
    .filter((capsule) => capsule.roles.includes(role))
    .sort((a, b) => a.stage - b.stage || a.position - b.position);
}

export function groupByStage(capsules: TrainingCapsule[]): { stage: number; capsules: TrainingCapsule[] }[] {
  const groups = new Map<number, TrainingCapsule[]>();
  for (const capsule of capsules) groups.set(capsule.stage, [...(groups.get(capsule.stage) ?? []), capsule]);
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([stage, items]) => ({ stage, capsules: items }));
}

/** 75 → "1:15". */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Una cápsula cuenta como vista cuando el video llega a este porcentaje (o termina). */
export const SEEN_THRESHOLD = 0.9;

export function reachedSeen(currentTime: number, duration: number): boolean {
  return Number.isFinite(duration) && duration > 0 && currentTime / duration >= SEEN_THRESHOLD;
}

export interface OnboardingProgressSummary {
  seen: number;
  total: number;
  percent: number;
  complete: boolean;
}

/** Avance del Onboarding: cuántas de las cápsulas de su perfil ya vio la persona. */
export function onboardingProgress(capsules: TrainingCapsule[], seenIds: ReadonlySet<string>): OnboardingProgressSummary {
  const total = capsules.length;
  const seen = capsules.filter((capsule) => seenIds.has(capsule.id)).length;
  return { seen, total, percent: total === 0 ? 0 : Math.round((seen / total) * 100), complete: total > 0 && seen === total };
}

/** Pantalla del Onboarding de cada perfil que lo tiene. */
export const ONBOARDING_HREF: Partial<Record<Role, string>> = {
  ADMIN: "/admin/onboarding",
  ENCARGADO: "/encargado/onboarding",
  PROPIETARIO: "/propietario/onboarding",
  GERENTE: "/gerencia/onboarding",
  SUPERVISOR: "/supervisor/onboarding",
  ADMIN_OBRA: "/admin-obra/onboarding",
};

/** Avance del Onboarding de una persona según la base (lista de Usuarios del Coordinador). */
export interface UserOnboardingProgress extends OnboardingProgressSummary {
  lastSeenAt: string | null;
}

/** Desde conteos: total 0 significa que el perfil no tiene cápsulas («Sin onboarding»). */
export function progressFromCounts(seen: number, total: number, lastSeenAt: string | null = null): UserOnboardingProgress {
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const safeSeen = Number.isFinite(seen) && seen > 0 ? Math.min(Math.floor(seen), safeTotal) : 0;
  return {
    seen: safeSeen,
    total: safeTotal,
    percent: safeTotal === 0 ? 0 : Math.round((safeSeen / safeTotal) * 100),
    complete: safeTotal > 0 && safeSeen === safeTotal,
    lastSeenAt,
  };
}

/** Respuesta de `onboarding_progress_by_user()` a un mapa por usuario. Ignora filas mal formadas. */
export function parseProgressByUser(rows: unknown): Map<string, UserOnboardingProgress> {
  const result = new Map<string, UserOnboardingProgress>();
  if (!Array.isArray(rows)) return result;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (typeof r.userId !== "string") continue;
    const lastSeenAt = typeof r.lastSeenAt === "string" && r.lastSeenAt ? r.lastSeenAt : null;
    result.set(r.userId, progressFromCounts(Number(r.seen), Number(r.total), lastSeenAt));
  }
  return result;
}
