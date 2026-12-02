import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { AddAssetProvider } from "@/components/AddAssetContext";
import { Nav } from "@/components/Nav";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Finances · Patrimonio",
  description: "Seguimiento de patrimonio y cartera de inversiones. Tus datos se guardan solo en este dispositivo.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Finances", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f5fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0c13" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={inter.variable}>
      <body className="min-h-dvh">
        <Providers>
          <AddAssetProvider>
            <Nav />
            <main className="mx-auto max-w-6xl px-4 pb-8 pt-5 sm:pb-10">{children}</main>
            <footer className="mx-auto max-w-6xl px-4 pb-28 text-xs text-muted sm:pb-8">
              Tus datos se guardan solo en este navegador. Acciones y ETFs: Yahoo Finance (cada ~30 min). Cripto:
              CoinGecko. Con fines informativos.
            </footer>
          </AddAssetProvider>
        </Providers>
      </body>
    </html>
  );
}
