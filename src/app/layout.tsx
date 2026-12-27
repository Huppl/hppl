import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { GrainOverlay } from "@/components/GrainOverlay";
import { InteractionInit } from "@/components/InteractionInit";
import { RevealObserver } from "@/components/RevealObserver";

const displayFont = localFont({
  src: [
    { path: "./fonts/NonBureauExtended-ThinItalic.otf", weight: "100", style: "italic" },
    { path: "./fonts/NonBureauExtended-Light.otf", weight: "300", style: "normal" },
    { path: "./fonts/NonBureauExtended-LightItalic.otf", weight: "300", style: "italic" },
    { path: "./fonts/NonBureauExtended-Regular.otf", weight: "400", style: "normal" },
    { path: "./fonts/NonBureauExtended-SemiBold.otf", weight: "600", style: "normal" },
    { path: "./fonts/NonBureauExtended-Bold.otf", weight: "700", style: "normal" },
    { path: "./fonts/NonBureauExtended-Black.otf", weight: "900", style: "normal" },
  ],
  variable: "--font-display",
  display: "swap",
});

const bodyFont = localFont({
  src: [
    { path: "./fonts/NonBureau-Regular.otf", weight: "400", style: "normal" },
    { path: "./fonts/NonBureau-RegularItalic.otf", weight: "400", style: "italic" },
    { path: "./fonts/NonBureau-Medium.otf", weight: "500", style: "normal" },
    { path: "./fonts/NonBureau-SemiBold.otf", weight: "600", style: "normal" },
  ],
  variable: "--font-body",
  display: "swap",
});

const markFont = localFont({
  src: [
    { path: "./fonts/NeutralFace-Regular.otf", weight: "400", style: "normal" },
    { path: "./fonts/NeutralFace-Bold.otf", weight: "700", style: "normal" },
  ],
  variable: "--font-mark",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HPL — Matvey Lukin | Portfolio",
  description: "Portfolio of Matvey Lukin — branding, identity, 3D and web systems.",
  metadataBase: new URL("https://hhppll.online"),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ru"
      className={`${displayFont.variable} ${bodyFont.variable} ${markFont.variable}`}
    >
      <body>
        <LanguageProvider>
          <AnalyticsTracker />
          <InteractionInit />
          <RevealObserver />
          <GrainOverlay />
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
