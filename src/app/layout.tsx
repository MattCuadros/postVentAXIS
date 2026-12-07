import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { MaintenanceBanner } from "@/components/session/maintenance-banner";
import { SessionProvider } from "@/data/session-context";
import { DataProvider } from "@/data/store-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "PostventAXIS",
  description: "Gestión de postventa y garantías para clientes de Axis.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CL" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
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
