/**
 * Instalación de PostventAXIS como app (PWA). Chrome y Edge disparan `beforeinstallprompt` apenas
 * carga la página, a veces antes de que React monte la pantalla /instalar; por eso un script
 * temprano (`INSTALL_CAPTURE_SCRIPT`, en el layout) lo guarda en `window.__pvInstallPrompt`.
 */

/** Evento `beforeinstallprompt` (no está en los tipos estándar del DOM). */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __pvInstallPrompt?: InstallPromptEvent | null;
  }
}

export const INSTALL_READY_EVENT = "pv-install-ready";

/** Script que corre antes de React: guarda el aviso de instalación y avisa a la pantalla. */
export const INSTALL_CAPTURE_SCRIPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__pvInstallPrompt=e;window.dispatchEvent(new Event("${INSTALL_READY_EVENT}"));});window.addEventListener("appinstalled",function(){window.__pvInstallPrompt=null;});`;

export type InstallPlatform = "chromium" | "ios" | "safari-mac" | "android" | "firefox" | "otro";

/** Navegador según el user agent, solo para elegir qué pasos mostrar si no hay aviso directo. */
export function detectPlatform(userAgent: string): InstallPlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (ua.includes("firefox")) return "firefox";
  if (ua.includes("android")) return "android";
  if (ua.includes("edg/") || ua.includes("chrome/") || ua.includes("crios")) return "chromium";
  if (ua.includes("safari") && ua.includes("macintosh")) return "safari-mac";
  return "otro";
}

/** Pasos cortos para instalar a mano, por navegador. */
export const MANUAL_STEPS: Record<InstallPlatform, string[]> = {
  chromium: [
    "Busca el ícono de instalar (una pantalla con una flecha) al final de la barra de direcciones y haz clic.",
    "Si no lo ves: en Chrome, menú ⋮ → «Transmitir, guardar y compartir» → «Instalar página como app». En Edge, menú … → «Aplicaciones» → «Instalar este sitio como aplicación».",
    "Confirma con «Instalar». PostventAXIS queda en el escritorio y en el menú Inicio.",
  ],
  "safari-mac": [
    "En la barra de menús de Safari, abre «Archivo» → «Agregar al Dock».",
    "Confirma con «Agregar». PostventAXIS queda en el Dock y en Aplicaciones.",
  ],
  ios: [
    "Toca el botón Compartir (el cuadrado con la flecha hacia arriba).",
    "Elige «Agregar a inicio» y luego «Agregar».",
  ],
  android: [
    "Abre el menú ⋮ de Chrome.",
    "Elige «Instalar app» o «Agregar a la pantalla principal» y confirma.",
  ],
  firefox: [
    "Firefox no instala apps web en el computador.",
    "Abre este mismo enlace en Chrome o Edge y aprieta «Instalar PostventAXIS».",
  ],
  otro: [
    "Abre este mismo enlace en Chrome o Edge.",
    "Aprieta «Instalar PostventAXIS» y confirma con «Instalar».",
  ],
};
