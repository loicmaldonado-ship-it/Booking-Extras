import type { Metadata } from "next";
import { apercuProjet } from "@/lib/apercu-lien";
import { PresencePartage } from "@/components/partage/presence-partage";
import { ContenuDocuments } from "@/components/partage/contenu-documents";
import { ContenuEssayages } from "@/components/partage/contenu-essayages";
import { ContenuTenuesCostume } from "@/components/tenues/contenu-tenues-costume";
import { LangToggle } from "@/components/partage/lang-toggle";
import { Logo } from "@/components/ui/logo";
import { OngletsCostume, ONGLETS_COSTUME } from "@/components/partage/onglets-costume";
import { resolvePartageToken, resolveDocumentsShareToken, VOLETS_COSTUME, type VoletCostume } from "@/lib/partage/data";
import { projetParLienCostume } from "@/lib/tenues/data";
import { projetNomPublic } from "@/lib/projets/types";
import { t, parseLang, type Lang } from "@/lib/i18n/partage";

// Lien costume (11/12/2026) : une seule page pour l'équipe costume, sans compte, en trois onglets — trombis et fiches
// mensuration, propositions de tenues, essayages. Un seul jeton ouvre les trois ; le couper les ferme tous.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const projet = await resolvePartageToken(token, "costume");
  return apercuProjet(projet?.id, {
    quoi: "Espace costume",
    description: "Booking jour par jour, trombis et fiches mensuration, propositions de tenues, essayages.",
    robots: { index: false, follow: false },
  });
}

export default async function PartageCostumePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ onglet?: string; date?: string; lang?: string; apercu?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const lang = parseLang(sp.lang);
  const projet = await resolvePartageToken(token, "costume");

  if (!projet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t(lang, "lien_introuvable")}</h1>
        <p className="text-text-muted">{t(lang, "lien_invalide")}</p>
      </div>
    );
  }

  const onglet: VoletCostume = (VOLETS_COSTUME as readonly string[]).includes(sp.onglet ?? "") ? (sp.onglet as VoletCostume) : "documents";
  // Aperçu ouvert par l'équipe casting depuis la page Partage : gardé d'un onglet à l'autre (ni prénom demandé, ni
  // visite comptée).
  const apercu = sp.apercu === "1";
  const adresse = (volet: VoletCostume, date?: string) =>
    `/partage/costume/${token}?onglet=${volet}${date ? `&date=${date}` : ""}&lang=${lang}${apercu ? "&apercu=1" : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <PresencePartage token={token} lang={lang} costume />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Logo iconSize={44} />
        <LangToggle lang={lang} basePath={`/partage/costume/${token}`} otherParams={{ onglet, date: sp.date, apercu: apercu ? "1" : undefined }} />
      </div>

      {apercu && (
        <p className="print-hide rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm font-semibold text-text">
          👁️ Aperçu : tu vois ce que voit l&apos;équipe costume avec ce lien. Ta visite n&apos;est pas comptée.
        </p>
      )}

      <div>
        <p className="text-sm font-semibold text-text">{lang === "en" ? "Costume department" : "Espace costume"}</p>
        <h1 className="text-2xl font-semibold">{projetNomPublic(projet)}</h1>
      </div>

      <OngletsCostume token={token} projetId={projet.id} actif={onglet} lang={lang} apercu={apercu} />

      <p className="text-text-muted">{lang === "en" ? ONGLETS_COSTUME[onglet].aideEn : ONGLETS_COSTUME[onglet].aideFr}</p>

      {onglet === "documents" && <VoletDocuments token={token} date={sp.date} lang={lang} apercu={apercu} />}
      {onglet === "tenues" && <VoletTenues token={token} date={sp.date} adresse={(d) => adresse("tenues", d)} lang={lang} />}
      {onglet === "essayages" && <ContenuEssayages token={token} projet={projet} lang={lang} confirmesSeulement />}
    </div>
  );
}

async function VoletDocuments({ token, date, lang, apercu }: { token: string; date?: string; lang: Lang; apercu: boolean }) {
  const share = await resolveDocumentsShareToken(token);
  if (!share) return <p className="text-sm text-text-muted">{t(lang, "lien_invalide")}</p>;
  return (
    <ContenuDocuments token={token} share={share} lang={lang} apercu={apercu} date={date} />
  );
}

async function VoletTenues({ token, date, adresse, lang }: { token: string; date?: string; adresse: (date: string) => string; lang: Lang }) {
  // Les propositions de tenues ne se consultent plus une fois le projet archivé.
  const projet = await projetParLienCostume(token);
  if (!projet) {
    return (
      <p className="text-sm text-text-muted">
        {lang === "en" ? "Outfit proposals are no longer available for this project." : "Les propositions de tenues ne sont plus disponibles pour ce projet."}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <ContenuTenuesCostume token={token} projet={projet} demandee={date} adresse={adresse} />
    </div>
  );
}
