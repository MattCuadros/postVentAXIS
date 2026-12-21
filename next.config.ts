import type { NextConfig } from "next";

/** Cabeceras de seguridad para todas las respuestas. */
const SECURITY_HEADERS = [
  // Nadie puede mostrar la app dentro de un marco de otro sitio (evita clics engañados).
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Cámara y micrófono: solo la propia app (fotos y videos de requerimientos).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  // Momento de la compilación: el banner de mantenimiento lo compara con el último despliegue
  // para ofrecer "Actualizar" a quien tenga abierta una versión anterior.
  env: { BUILD_TIME: new Date().toISOString() },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
