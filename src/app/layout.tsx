import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Finances · Patrimonio",
  description: "Seguimiento de patrimonio y cartera de inversiones. Tus datos se guardan solo en este dispositivo.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-dvh">
        <Providers>
          <Nav />
          <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
          <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-muted">
            Tus datos se guardan solo en este navegador. Cotizaciones de Yahoo Finance (acciones y ETFs, cada ~30 min)
            y CoinGecko (cripto), con fines informativos.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
