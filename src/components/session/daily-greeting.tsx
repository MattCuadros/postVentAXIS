"use client";

import { usePathname } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";
import { SixaDialog } from "@/components/session/sixa-dialog";
import { Button } from "@/components/ui/button";
import { markGreeted, wasGreeted } from "@/data/daily-greeting";
import { useOnboardingCapsules } from "@/data/use-onboarding-capsules";
import { useSession } from "@/data/session-context";
import { ONBOARDING_HREF } from "@/lib/capsules";
import { greetingFor, greetingText, hasDailyGreeting, PURPOSE } from "@/lib/daily-greetings";
import { todayIso } from "@/lib/format";

const noop = () => () => {};
/** Solo en el navegador, y no en los manejados por pruebas automáticas. */
const canGreet = () => navigator.webdriver !== true;

/**
 * Saludo diario de Sixa para el equipo Axis: al ingresar (y, con la sesión abierta, la primera vez
 * de cada día) cuando no quedan cápsulas del Onboarding por ver; si quedan, aparece
 * `OnboardingWelcome`. No lo ven los propietarios ni aparece en «Ver como».
 */
export function DailyGreeting() {
  const { realUser, viewAs } = useSession();
  const { enabled, state } = useOnboardingCapsules();
  const pathname = usePathname() ?? "";
  const ready = useSyncExternalStore(noop, canGreet, () => false);
  const [closed, setClosed] = useState<string | null>(null);
  const titleId = useId();

  if (!ready || !realUser || viewAs !== null || !hasDailyGreeting(realUser.role)) return null;
  // Con cápsulas pendientes (o sin saberlo aún) le toca a la bienvenida del Onboarding.
  if (enabled && state.status === "cargando") return null;
  if (enabled && state.status === "lista" && state.progress.total > 0 && !state.progress.complete) return null;
  const onboardingHref = ONBOARDING_HREF[realUser.role];
  if (onboardingHref && pathname.startsWith(onboardingHref)) return null;

  const userId = realUser.id;
  const today = todayIso();
  if (closed === `${today}|${userId}` || wasGreeted(userId, today)) return null;

  const greeting = greetingFor(userId, today);

  function close() {
    markGreeted(userId, today);
    setClosed(`${today}|${userId}`);
  }

  return (
    <SixaDialog labelledBy={titleId} badge="El saludo de Sixa" image="saludo" onClose={close}>
      <h2 id={titleId} className="text-lg leading-snug">{greetingText(greeting, realUser.name, today)}</h2>
      <p className="mt-4 border-t border-line-soft pt-4 text-sm text-ink-secondary">
        {PURPOSE.map((part, index) =>
          part.theme === greeting.theme
            ? <strong key={index} className="text-accent">{part.text}</strong>
            : <span key={index}>{part.text}</span>,
        )}
      </p>
      <Button size="lg" fullWidth className="mt-6" onClick={close}>¡Gracias, Sixa!</Button>
    </SixaDialog>
  );
}
