import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import Script from "next/script";
import { MaintenanceBanner } from "@/components/session/maintenance-banner";
import { SessionProvider } from "@/data/session-context";
import { DataProvider } from "@/data/store-context";
import { INSTALL_CAPTURE_SCRIPT } from "@/lib/install-app";
import "./globals.css";

export const metadata: Metadata = {
  title: "PostventAXIS",
  description: "Gestión de postventa y garantías para clientes de Axis.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CL" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {/* Guarda el aviso de instalación (PWA) antes de que React monte /instalar. */}
        <Script id="pv-install-capture" strategy="beforeInteractive">{INSTALL_CAPTURE_SCRIPT}</Script>
        <DataProvider>
          <MaintenanceBanner />
          <SessionProvider>{children}</SessionProvider>
        </DataProvider>
        {/* Vercel Web Analytics: visitas y páginas vistas, sin cookies ni datos personales. */}
        <Analytics />
      </body>
    </html>
  );
}
