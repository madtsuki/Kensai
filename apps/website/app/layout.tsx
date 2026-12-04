import { ConsentBanner } from "@/components/ConsentBanner";
import { DevAdminOverlay } from "@/components/DevAdminOverlay";
import { devAdminCredentials, devAdminEnabled } from "@/lib/devAdmin";
import { configuredBaseUrl } from "@/lib/email";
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

const SITE_DESCRIPTION = "Hack-and-slash action. Build your hero. Master the arena.";
const siteUrl = configuredBaseUrl();

export const metadata: Metadata = {
  // Absolute URLs for the link-preview images (each segment's opengraph-image.tsx). Without
  // a configured URL, Next falls back to the Vercel deployment URL, then localhost.
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: "Kensai",
  description: SITE_DESCRIPTION,
  openGraph: { type: "website", siteName: "Kensai", title: "Kensai", description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: "Kensai", description: SITE_DESCRIPTION },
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
