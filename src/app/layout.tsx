import { SITE_URL } from "@/lib/site-url";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { RegisterServiceWorker } from "@/components/register-service-worker";
import { cookies } from "next/headers";
import { getCurrentProfile, getSupportChef } from "@/lib/auth/session";
import { SESSION_STARTED_AT_COOKIE } from "@/lib/auth/session-timeout";

// Self-hosted (not fetched from Google Fonts at build time): avoids a build
// depending on an external CDN being reachable, which matters both for
// build reliability and for the app's offline-first goals.
const spaceGrotesk = localFont({
  src: [
    { path: "./fonts/SpaceGrotesk-500.ttf", weight: "500", style: "normal" },
    { path: "./fonts/SpaceGrotesk-600.ttf", weight: "600", style: "normal" },
    { path: "./fonts/SpaceGrotesk-700.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-space-grotesk",
  display: "swap",
});

// Police du nom « BOOKING EXTRAS » du logo (Raleway, licence SIL OFL), pour le slogan de l'accueil.
const raleway = localFont({
  src: [{ path: "./fonts/Raleway-variable.ttf", weight: "100 900", style: "normal" }],
  variable: "--font-raleway",
  display: "swap",
});

const inter = localFont({
  src: [{ path: "./fonts/Inter-400.woff2", weight: "400", style: "normal" }],
  variable: "--font-inter",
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
  // Début de la session d'équipe (cookie indicatif) : sert au compte à rebours avant la déconnexion d'1 h.
  const debutSession = Number((await cookies()).get(SESSION_STARTED_AT_COOKIE)?.value) || null;

  return (
    <html
      lang="fr"
      className={`${spaceGrotesk.variable} ${inter.variable} ${raleway.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col text-text">
        <RegisterServiceWorker />
        <AppShell profile={profile} supportChef={supportChef} debutSession={debutSession}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
