"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AxisBand } from "@/components/brand/axis-band";
import { AxisLogo } from "@/components/brand/axis-logo";
import { Tagline } from "@/components/brand/tagline";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { detectPlatform, INSTALL_READY_EVENT, MANUAL_STEPS, type InstallPlatform } from "@/lib/install-app";

type Stage = "buscando" | "lista" | "instalando" | "instalada" | "manual";

/** Espera máxima por el aviso de instalación de Chrome o Edge antes de mostrar los pasos a mano. */
const PROMPT_WAIT_MS = 2500;

/**
 * Instalar PostventAXIS en el escritorio con un solo botón. Se abre con o sin sesión (el enlace
 * va en correos). En Chrome y Edge el botón abre el aviso de instalación del navegador; en los
 * demás, o si la app ya está instalada, se muestran pasos cortos.
 */
export default function InstalarPage() {
  const [stage, setStage] = useState<Stage>("buscando");
  const [platform, setPlatform] = useState<InstallPlatform>("otro");

  useEffect(() => {
    // El estado inicial se lee del navegador después del primer render (no existe en el servidor).
    const init = window.setTimeout(() => {
      setPlatform(detectPlatform(navigator.userAgent));
      if (window.matchMedia("(display-mode: standalone)").matches) setStage("instalada");
      else if (window.__pvInstallPrompt) setStage("lista");
    }, 0);
    const onReady = () => setStage("lista");
    const onInstalled = () => setStage("instalada");
    window.addEventListener(INSTALL_READY_EVENT, onReady);
    window.addEventListener("appinstalled", onInstalled);
    const timer = window.setTimeout(() => setStage((current) => (current === "buscando" ? "manual" : current)), PROMPT_WAIT_MS);
    return () => {
      window.removeEventListener(INSTALL_READY_EVENT, onReady);
      window.removeEventListener("appinstalled", onInstalled);
      window.clearTimeout(init);
      window.clearTimeout(timer);
    };
  }, []);

  async function install() {
    const prompt = window.__pvInstallPrompt;
    if (!prompt) {
      setStage("manual");
      return;
    }
    setStage("instalando");
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    window.__pvInstallPrompt = null;
    setStage(outcome === "accepted" ? "instalada" : "manual");
  }

  return (
    <main className="flex min-h-full flex-1 flex-col bg-surface">
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 py-10 sm:justify-center">
        <div className="mb-6 flex flex-col items-center gap-6 text-center">
          <AxisLogo width={180} priority />
          <div>
            <h1 className="text-2xl font-bold text-accent">Instala PostventAXIS</h1>
            <p className="mt-2 text-sm text-ink-secondary">Déjala en tu escritorio y ábrela como cualquier programa.</p>
          </div>
        </div>

        <Card className="border border-line-soft p-5 sm:p-6">
          <div className="flex flex-col items-center gap-5 text-center">
            <Image src="/sixa/saludo.webp" alt="Sixa, la asistente de PostventAXIS, saludando" width={110} height={144} priority />

            {stage === "buscando" && (
              <p role="status" className="text-sm text-ink-secondary">Preparando la instalación…</p>
            )}

            {(stage === "lista" || stage === "instalando") && (
              <>
                <Button size="lg" fullWidth onClick={() => void install()} disabled={stage === "instalando"}>
                  Instalar PostventAXIS
                </Button>
                <p className="text-xs text-ink-secondary">El navegador te pedirá confirmar con «Instalar».</p>
              </>
            )}

            {stage === "instalada" && (
              <>
                <Notice tone="success">PostventAXIS ya está instalada. La encuentras en tu escritorio y en el menú Inicio.</Notice>
                <Link href="/login" className={buttonClassName({ size: "lg", fullWidth: true })}>Abrir PostventAXIS</Link>
              </>
            )}

            {stage === "manual" && (
              <div className="w-full text-left">
                <p className="text-sm font-bold text-ink">Así la instalas</p>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink">
                  {MANUAL_STEPS[platform].map((step) => <li key={step}>{step}</li>)}
                </ol>
                <p className="mt-4 text-xs text-ink-secondary">Si ya la instalaste antes, búscala en tu escritorio o en el menú Inicio.</p>
              </div>
            )}
          </div>
        </Card>

        <div className="mt-6 text-center">
          <Link href="/login" className="text-sm font-bold text-accent hover:underline">Entrar sin instalar</Link>
        </div>
        <Tagline className="mt-10" />
      </section>
      <AxisBand />
    </main>
  );
}
