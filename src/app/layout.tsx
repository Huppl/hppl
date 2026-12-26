import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n";

const neutral = localFont({
  src: "./fonts/NeutralFace.woff",
  variable: "--font-neutral",
  preload: false,
  display: "swap",
});
const nonBureau = localFont({
  src: "./fonts/NonBureau-Regular.otf",
  variable: "--font-nonbureau",
  preload: false,
  display: "swap",
});
const geologica = localFont({
  src: "./fonts/Geologica.ttf",
  weight: "100 900",
  variable: "--font-geologica",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HPL // VISUAL RESEARCH",
  description: "Portfolio of Matvey Lukin — visual research, 3D, branding and creative coding.",
  metadataBase: new URL("https://hhppll.online"),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" className={`${neutral.variable} ${nonBureau.variable} ${geologica.variable}`}>
      <body>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
