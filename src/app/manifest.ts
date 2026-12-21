import type { MetadataRoute } from "next";

/**
 * Manifiesto de la app instalable (PWA). Con esto Chrome y Edge ofrecen «Instalar PostventAXIS»
 * y la página /instalar puede abrir el aviso de instalación con un solo botón.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PostventAXIS",
    short_name: "PostventAXIS",
    description: "Gestión de postventa y garantías de Axis Desarrollos Constructivos.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#003399",
    lang: "es-CL",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
