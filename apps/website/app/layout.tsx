import { ConsentBanner } from "@/components/ConsentBanner";
import { DevAdminOverlay } from "@/components/DevAdminOverlay";
import { devAdminCredentials, devAdminEnabled } from "@/lib/devAdmin";
import { SiteFooter } from "@/components/LegalLinks";
import { CrtOverlay } from "@/components/arcade/CrtOverlay";
import { SiteHeader } from "@/components/arcade/ArcadeHeader";
import type { Metadata, Viewport } from "next";
import { Press_Start_2P, VT323 } from "next/font/google";
import "./globals.css";

const pressStart = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-press-start",
});

const vt323 = VT323({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-vt323",
});

export const metadata: Metadata = {
  title: "Kensai",
  description: "Hack-and-slash action. Compete on the leaderboard. Master the arena.",
  // Added to an iPhone home screen, the game opens without Safari's bars (app/manifest.ts).
  appleWebApp: { capable: true, title: "Kensai", statusBarStyle: "black-translucent" },
};

/** Edge-to-edge on phones (the game pads itself with safe-area insets). */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0614",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${pressStart.variable} ${vt323.variable}`}>
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
        <ConsentBanner />
        <CrtOverlay />
        {devAdminEnabled() && <DevAdminOverlay {...devAdminCredentials()} />}
      </body>
    </html>
  );
}
