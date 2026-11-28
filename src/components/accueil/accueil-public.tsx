import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { AnnoncesOuvertes } from "@/components/candidats/annonces-ouvertes";
import { getCurrentFigurant } from "@/lib/candidats/session";
import { getReferences } from "@/lib/references/data";
import { BandeauReferences } from "./bandeau-references";
import { CONTACT_SUPPORT_EMAIL } from "@/lib/legal/contact";

const ETAPES = [
  {
    titre: "Crée ton profil, une fois",
    texte: "Tes coordonnées, tes mensurations et quelques photos. Tu pourras les modifier quand tu veux.",
  },
  {
    titre: "Postule aux annonces",
    texte: "Tes infos sont déjà remplies : il ne reste qu'à indiquer tes disponibilités et tes photos pour l'annonce.",
  },
  {
    titre: "On te recontacte",
    texte: "Si ton profil correspond, l'équipe casting te propose des dates. Tu suis tout depuis ton espace.",
  },
];

// Accueil public (« / » sans compte équipe) : présenter le site, créer son
// compte candidat·e ou se connecter, voir les annonces ouvertes.
export async function AccueilPublic() {
  const [candidat, references] = await Promise.all([getCurrentFigurant(), getReferences({ visiblesSeulement: true })]);

  return (
    <div className="flex flex-col gap-12">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Logo iconSize={44} />
        <Link href="/login" className="text-sm text-text hover:text-text">
          Espace équipe casting →
        </Link>
      </header>

      <section className="flex flex-col items-center gap-8 md:flex-row md:gap-12">
        {/* Clap du logo en grand, comme sur le logo (image d'origine, non redessinée). */}
        {/* eslint-disable-next-line @next/next/no-img-element -- logo statique */}
        <img src="/logo/clap.png" alt="" className="h-40 w-auto shrink-0 sm:h-48 lg:h-56" />
        <div className="flex min-w-0 flex-col items-center gap-5 text-center md:items-start md:text-left">
          {/* Même police et même couleur que le nom du logo ; une seule ligne dès la largeur tablette. */}
          {/* Police et espacement en style direct : la règle globale des h1 (police des titres) l'emporterait sinon. */}
          <h1
            style={{ fontFamily: "var(--font-raleway), sans-serif", letterSpacing: "0.12em" }}
            className="text-[clamp(1rem,4.4vw,1.2rem)] font-semibold uppercase leading-snug text-[#210063] [text-wrap:balance] md:whitespace-nowrap md:text-[clamp(0.8rem,1.95vw,1.35rem)]"
          >
            Site spécialisé en casting rôles et figuration
          </h1>
          <p className="max-w-xl text-lg text-text-muted">
            Créé et géré par des chargé·es de casting membres de l&apos;ACFDA.
          </p>
        <div className="flex flex-wrap items-center justify-center gap-3 md:justify-start">
          {candidat ? (
            <Link
              href="/compte"
              className="rounded-full bg-coral px-6 py-3 font-semibold text-ink transition-colors hover:bg-coral-hover"
            >
              Mon espace →
            </Link>
          ) : (
            <>
              <Link
                href="/compte/inscription"
                className="rounded-full bg-coral px-6 py-3 font-semibold text-ink transition-colors hover:bg-coral-hover"
              >
                Créer mon compte
              </Link>
              <Link
                href="/compte/connexion"
                className="rounded-full border border-border px-6 py-3 font-medium text-text transition-colors hover:border-coral/60"
              >
                Me connecter
              </Link>
            </>
          )}
        </div>
          <p className="text-sm font-medium text-turquoise">
            Booking Extras est gratuit et le sera toujours : aucune somme d&apos;argent ne te sera jamais demandée.
          </p>
        </div>
      </section>

      <BandeauReferences references={references} />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {ETAPES.map((e, i) => (
          <Card key={e.titre} className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-coral tabular-nums">{i + 1}</span>
            <h2 className="font-semibold">{e.titre}</h2>
            <p className="text-sm text-text-muted">{e.texte}</p>
          </Card>
        ))}
      </section>

      <section className="max-w-2xl">
        <AnnoncesOuvertes />
      </section>

      <footer className="flex flex-wrap gap-4 border-t border-border pt-6 text-xs text-text-muted">
        <span>
          Une question ?{" "}
          <a href={`mailto:${CONTACT_SUPPORT_EMAIL}`} className="text-coral hover:underline">
            {CONTACT_SUPPORT_EMAIL}
          </a>
        </span>
        <Link href="/confidentialite" className="hover:text-text">
          Confidentialité
        </Link>
        <Link href="/login" className="hover:text-text">
          Espace équipe casting
        </Link>
      </footer>
    </div>
  );
}
