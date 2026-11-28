import { Providers } from "@/components/providers";
import { ConsentBanner } from "@/components/ConsentBanner";
import { SiteFooter } from "@/components/LegalLinks";
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kensai",
  description: "Hack-and-slash action. Compete on the leaderboard. Master the arena.",
};

/** Edge-to-edge on phones (the game pads itself with safe-area insets). */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a0f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>
          {children}
          <SiteFooter />
          <ConsentBanner />
        </Providers>
      </body>
    </html>
  );
}
