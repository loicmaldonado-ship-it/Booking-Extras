import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SESSION_STARTED_AT_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session-timeout";
import { APP_SECTIONS, hasSectionAccess } from "@/lib/auth/sections";
import { nouveauNonce, politiqueContenu } from "@/lib/securite/csp";

const PUBLIC_PREFIXES = [
  "/login",
  "/auth/invite",
  "/auth/reconnecter",
  "/auth/confirm",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/postuler",
  "/confidentialite",
  "/disponibilites",
  "/partage/documents",
  "/partage/essayages",
  "/partage/casting",
  "/partage/validation",
  "/partage/tenues",
  // Lien costume : une page, trois onglets (trombis et fiches, propositions de tenues, essayages).
  "/partage/costume",
  // Lien personnel de dépôt des propositions de tenues (jeton = accès, sans compte).
  "/tenues/",
  "/casting/upload",
  "/casting/rejoindre",
  "/agent/",
  "/api/relais-textos",
  "/api/cron/",
  "/api/videos/alleger",
  "/api/erreurs-client",
  "/relais-textos",
  "/recu/",
  // Sondage de disponibilités : lien personnel de réponse (jeton = accès, sans compte).
  "/sondage/",
  "/compte",
  "/mineurs/depot/",
  "/mineurs/partage/",
  "/mineurs/production/",
  "/piece/",
  // Image d'aperçu des liens partagés (titre seul, signé) : lue par Mail, Messages, WhatsApp sans compte.
  "/apercu-lien",
  // Adresses réellement servies (corrigé le 30/10/2026 : "/manifest.ts" ne correspondait à rien, le manifeste et ses
  // icônes redirigeaient vers /login pour un visiteur non connecté → installation de l'appli cassée sur mobile).
  "/manifest.webmanifest",
  "/logo/",
  "/icon",
  "/apple-icon",
  "/offline",
  "/robots.txt",
  "/sitemap.xml",
  // Fichier de validation Google Search Console : à garder, sinon la propriété est dévalidée.
  "/google4b793a29b6128bef.html",
];

// Page à retrouver après la connexion : null pour l'accueil, la connexion elle-même et les appels de fond (/api).
function pageDemandee(request: NextRequest): string | null {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/" || pathname === "/login" || pathname.startsWith("/api/")) return null;
  return `${pathname}${search ?? ""}`;
}

// « / » est l'accueil public pour un·e visiteur·se non connecté·e (et le
// tableau de bord pour l'équipe) : exact, sinon tout serait public.
function isPublic(pathname: string) {
  return pathname === "/" || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

// Site public en HTTPS (pas localhost) : les ressources http:// sont forcées en https://.
function sitePublicHttps(): boolean {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "");
    return u.protocol === "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  // CSP avec nonce (audit du 31/10/2026) : Next lit le nonce dans l'en-tête de la requête et l'applique à ses scripts.
  const nonce = nouveauNonce();
  const csp = politiqueContenu({
    nonce,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    dev: process.env.NODE_ENV === "development",
    https: sitePublicHttps(),
  });
  // Recalculé après chaque écriture de cookie de session : les en-têtes transmis aux pages restent à jour.
  const suivant = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", csp);
    return NextResponse.next({ request: { headers } });
  };
  const reponse = await traiter(request, suivant);
  reponse.headers.set("Content-Security-Policy", csp);
  return reponse;
}

async function traiter(request: NextRequest, suivant: () => NextResponse): Promise<NextResponse> {
  let response = suivant();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = suivant();
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  // Jeton vérifié sur place avec la clé publique du projet (getClaims, clé ES256 gardée en mémoire) au lieu d'un appel
  // au service d'authentification ; la session est revérifiée en base juste après (session_equipe : non révoquée,
  // moins d'une heure sans activité, compte non suspendu), avec la fiche du compte dans la même requête. Avant : trois
  // allers-retours à la suite (getUser, staff_session_is_current, profiles) avant chaque page.
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  const user = userId ? { id: userId } : null;
  type EtatSession = { role: string | null; sections_autorisees: string[] | null };
  let etat: EtatSession | null = null;

  if (user) {
    const { data, error: sessionError } = await supabase.rpc("session_equipe");
    etat = data as EtatSession | null;
    if (sessionError || !etat) {
      await supabase.auth.signOut();
      // Session terminée (1 h sans activité) : après la connexion, retour à la page demandée — indispensable quand on
      // arrive d'une notification du téléphone.
      const connexion = new URL("/login", request.url);
      const demandee = pageDemandee(request);
      if (demandee) connexion.searchParams.set("next", demandee);
      const signedOutResponse = NextResponse.redirect(connexion);
      // Preserve the auth cookie removals written by Supabase on the redirect.
      for (const cookie of response.cookies.getAll()) signedOutResponse.cookies.set(cookie);
      signedOutResponse.cookies.delete(SESSION_STARTED_AT_COOKIE);
      return signedOutResponse;
    }
    const startedAt = request.cookies.get(SESSION_STARTED_AT_COOKIE)?.value;

    // Cookie indicatif seulement : son absence ne prolonge pas la session,
    // dont la durée est contrôlée en base.
    if (!startedAt) {
      response.cookies.set(SESSION_STARTED_AT_COOKIE, Date.now().toString(), {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge: SESSION_MAX_AGE_SECONDS,
      });
    }
  }

  // Restriction d'accès par section pour les assistant·es (choix cochés par
  // la cheffe dans la console Équipe) — seul choke-point qui couvre toutes
  // les sous-routes de chaque section, plutôt que de patcher chaque page.
  if (user) {
    const matchedSection = APP_SECTIONS.find((s) => request.nextUrl.pathname.startsWith(s.key));
    if (matchedSection) {
      if (
        etat?.role === "assistant" &&
        !hasSectionAccess({ role: "assistant", sectionsAutorisees: etat.sections_autorisees }, matchedSection.key)
      ) {
        const url = request.nextUrl.clone();
        url.pathname = "/";
        url.search = "";
        return NextResponse.redirect(url);
      }
    }
  }

  if (!user && !isPublic(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    // Avec ses réglages (« ?projet=… ») : sans eux, on revenait sur la bonne page mais pas au bon endroit.
    url.searchParams.set("next", pageDemandee(request) ?? request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  if (user && request.nextUrl.pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|sw\\.js|fonts/).*)"],
};
