import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { OfflineBanner } from "@/components/offline-banner";

export const metadata: Metadata = {
  title: "ERP Hotels Cameroun",
  description: "PMS/ERP hotelier hybride local + cloud pour le Cameroun",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#1d4ed8",
};

export default function RootLayout({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <html lang="fr">
      <body>
        <Providers>
          <ServiceWorkerRegister />
          <OfflineBanner />
          {children}
        </Providers>
      </body>
    </html>
  );
}
