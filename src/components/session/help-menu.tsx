"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { compressPhoto } from "@/components/tickets/media-picker";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CheckIcon, DownloadIcon, MailIcon, PlayIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Textarea } from "@/components/ui/textarea";
import { openOnboardingTour } from "@/components/session/onboarding-tour";
import { OnboardingProgressBar } from "@/components/session/onboarding-progress-bar";
import { useOnboardingCapsules } from "@/data/use-onboarding-capsules";
import { ONBOARDING_HREF } from "@/lib/capsules";
import { FEEDBACK_KIND_LABEL, FEEDBACK_KINDS, feedbackMail, feedbackSchema, MANUALS_BY_ROLE, MAX_SCREENSHOT_BYTES, type FeedbackKind } from "@/lib/help";
import { ROLE_LABEL } from "@/lib/user-import";
import type { User } from "@/types/domain";

const FEEDBACK_TO = "mcuadros@axisdc.cl";

/**
 * Botón «Ayuda» del encabezado: descarga el manual del perfil de quien ingresó y abre el formulario
 * para proponer mejoras o reportar errores (llegan por correo; sin SMTP, se abre el correo listo).
 */
export function HelpMenu({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const manuals = MANUALS_BY_ROLE[user.role];
  const onboarding = useOnboardingCapsules();
  const onboardingHref = onboarding.enabled ? ONBOARDING_HREF[user.role] : undefined;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-pill border border-line px-3 text-sm font-bold text-accent transition-colors hover:border-accent hover:bg-accent-soft"
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-current text-xs leading-none">?</span>
        <span className="hidden sm:inline">Ayuda</span>
        <span className="sr-only sm:hidden">Ayuda</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-20 mt-2 w-72 origin-top-right rounded-lg border border-line-soft bg-surface p-3 shadow-raised animate-menu-in">
          {manuals.map((manual) => (
            <a
              key={manual.href}
              role="menuitem"
              href={manual.href}
              download={manual.filename}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-ink hover:bg-accent-soft"
              onClick={() => setOpen(false)}
            >
              <DownloadIcon className="h-5 w-5 shrink-0 text-accent" />
              <span>Descargar {manual.label.charAt(0).toLocaleLowerCase("es") + manual.label.slice(1)}<span className="block text-xs text-ink-meta">PDF</span></span>
            </a>
          ))}
          {onboardingHref && (
            <Link
              role="menuitem"
              href={onboardingHref}
              className="flex items-start gap-3 rounded-md px-3 py-2 text-sm text-ink hover:bg-accent-soft"
              onClick={() => setOpen(false)}
            >
              {onboarding.state.status === "lista" && onboarding.state.progress.complete
                ? <CheckIcon className="h-5 w-5 shrink-0 text-success" />
                : <PlayIcon className="h-5 w-5 shrink-0 text-accent" />}
              <span className="min-w-0 flex-1">
                Onboarding
                {onboarding.state.status === "lista" && onboarding.state.progress.total > 0
                  ? <OnboardingProgressBar progress={onboarding.state.progress} className="mt-1" />
                  : <span className="block text-xs text-ink-meta">Cápsulas en video de tu perfil</span>}
              </span>
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-accent-soft"
            onClick={() => { setOpen(false); openOnboardingTour(); }}
          >
            <PlayIcon className="h-5 w-5 shrink-0 text-accent" />
            <span>Recorrido guiado<span className="block text-xs text-ink-meta">Lo principal de tu perfil, por capítulos</span></span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-accent-soft"
            onClick={() => { setOpen(false); setFeedbackOpen(true); }}
          >
            <MailIcon className="h-5 w-5 shrink-0 text-accent" />
            <span>Proponer mejora o reportar error<span className="block text-xs text-ink-meta">Le llega al equipo de PostventAXIS</span></span>
          </button>
        </div>
      )}
      <FeedbackDialog user={user} open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}

function FeedbackDialog({ user, open, onClose }: { user: User; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const [kind, setKind] = useState<FeedbackKind>("MEJORA");
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);

  function reset() { setKind("MEJORA"); setMessage(""); setScreenshot(null); setError(""); setNotice(null); }
  function close() { onClose(); if (notice?.tone === "success") reset(); }

  async function pickScreenshot(file: File | undefined) {
    setError("");
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("La captura debe ser una imagen."); return; }
    try {
      const compressed = await compressPhoto(file);
      if (compressed.length * 0.75 > MAX_SCREENSHOT_BYTES) { setError("La captura es muy pesada; prueba con una más pequeña."); return; }
      setScreenshot(compressed);
    } catch { setError("No pudimos leer esa imagen."); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    const input = { kind, message, page: pathname, screenshot };
    const parsed = feedbackSchema.safeParse(input);
    if (!parsed.success) { setError(parsed.error.issues[0]?.path[0] === "message" ? parsed.error.issues[0].message : "Revisa la captura adjunta."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data) });
      const data = await response.json().catch(() => ({})) as { ok?: boolean; reason?: string };
      if (response.ok && data.ok) {
        setNotice({ tone: "success", text: "¡Gracias! Tu mensaje llegó al equipo de PostventAXIS." });
        setMessage(""); setScreenshot(null);
      } else if (data.reason === "NO_DISPONIBLE") {
        const mail = feedbackMail(parsed.data, { name: user.name, email: user.email, roleLabel: ROLE_LABEL[user.role] });
        window.location.href = `mailto:${FEEDBACK_TO}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.paragraphs.join("\n\n").slice(0, 1800))}`;
        setNotice({ tone: "info", text: `Abrimos tu correo con el mensaje listo para ${FEEDBACK_TO}.${screenshot ? " Adjunta la captura antes de enviar." : ""}` });
      } else {
        setNotice({ tone: "danger", text: data.reason === "LIMITE" ? "Enviaste varios mensajes en la última hora. Intenta más tarde." : data.reason === "SIN_SESION" ? "Tu sesión expiró. Vuelve a ingresar e intenta de nuevo." : "No pudimos enviar el mensaje. Intenta de nuevo." });
      }
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onClose={close} title="Proponer mejora o reportar error">
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm font-bold text-ink">¿Qué quieres enviar?</legend>
          {FEEDBACK_KINDS.map((item) => (
            <label key={item} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border px-4 text-sm ${kind === item ? "border-accent bg-accent-soft font-bold text-accent" : "border-line text-ink"}`}>
              <input type="radio" name="feedback-kind" className="sr-only" checked={kind === item} onChange={() => setKind(item)} />
              {FEEDBACK_KIND_LABEL[item]}
            </label>
          ))}
        </fieldset>
        <Textarea
          label={kind === "ERROR" ? "¿Qué pasó y qué esperabas que pasara?" : "¿Qué mejorarías y para qué te serviría?"}
          name="feedback-message"
          rows={6}
          value={message}
          error={error}
          placeholder={kind === "ERROR" ? "Ej.: al guardar la visita aparece un error y no se registra." : "Ej.: poder filtrar la bandeja por torre."}
          onChange={(event) => { setMessage(event.target.value); setError(""); }}
        />
        <div>
          <label htmlFor="feedback-screenshot" className="text-sm font-bold text-ink">Captura de pantalla (opcional)</label>
          <input id="feedback-screenshot" type="file" accept="image/*" className="mt-1 block w-full text-sm text-ink file:mr-3 file:rounded-md file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-sm file:font-bold file:text-accent" onChange={(event) => void pickScreenshot(event.target.files?.[0])} />
          {screenshot && (
            <div className="mt-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (data URL) */}
              <img src={screenshot} alt="Captura adjunta" className="h-16 w-auto rounded border border-line-soft" />
              <button type="button" className="text-sm font-bold text-accent hover:underline" onClick={() => setScreenshot(null)}>Quitar</button>
            </div>
          )}
        </div>
        <p className="text-xs text-ink-meta">Se envía con tu nombre, perfil, correo y la pantalla donde estás ({pathname}), para poder responderte.</p>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>Cerrar</Button>
          <Button type="submit" disabled={busy}>{busy ? "Enviando…" : "Enviar"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
