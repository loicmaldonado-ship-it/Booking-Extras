import { SITE_URL } from "@/lib/site-url";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { RegisterServiceWorker } from "@/components/register-service-worker";
import { Analytics } from "@vercel/analytics/next";
import { getCurrentProfile, getSupportChef } from "@/lib/auth/session";

// Self-hosted (not fetched from Google Fonts at build time): avoids a build
// depending on an external CDN being reachable, which matters both for
// build reliability and for the app's offline-first goals.
// Polices du site (13/12/2026, choix de Loïc : « Studio ») : Clash Display pour les titres, Satoshi pour le texte.
// Fichiers variables de Fontshare (Indian Type Foundry, licence gratuite avec usage commercial), hébergés ici.
const clashDisplay = localFont({
  src: [{ path: "./fonts/ClashDisplay-variable.woff2", weight: "200 700", style: "normal" }],
  variable: "--font-clash-display",
  display: "swap",
});

// Police du nom « BOOKING EXTRAS » du logo (Raleway, licence SIL OFL), pour le slogan de l'accueil.
const raleway = localFont({
  src: [{ path: "./fonts/Raleway-variable.ttf", weight: "100 900", style: "normal" }],
  variable: "--font-raleway",
  display: "swap",
});

const satoshi = localFont({
  src: [{ path: "./fonts/Satoshi-variable.woff2", weight: "300 900", style: "normal" }],
  variable: "--font-satoshi",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Booking Extras",
  description:
    "Booking Extras, site spécialisé en casting rôles et figuration, créé et géré par des chargé·es de casting. Crée ton compte gratuit et candidate aux annonces ouvertes.",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Booking Extras",
    title: "Booking Extras — casting rôles et figuration",
    description: "Crée ton compte gratuit et candidate aux annonces de casting ouvertes.",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Booking Extras",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [profile, supportChef] = await Promise.all([getCurrentProfile(), getSupportChef()]);

  return (
    <html
      lang="fr"
      className={`${clashDisplay.variable} ${satoshi.variable} ${raleway.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col text-text">
        <RegisterServiceWorker />
        <AppShell profile={profile} supportChef={supportChef}>
          {children}
        </AppShell>
        {/* Vercel Web Analytics (20/12/2026, demande de Loïc) : visites et pages vues, sans cookie. */}
        <Analytics />
      </body>
    </html>
  );
}
