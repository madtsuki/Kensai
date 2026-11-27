import { Providers } from "@/components/providers";
import { ConsentBanner } from "@/components/ConsentBanner";
import { SiteFooter } from "@/components/LegalLinks";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kensai",
  description: "Hack-and-slash action. Compete on the leaderboard. Master the arena.",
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
