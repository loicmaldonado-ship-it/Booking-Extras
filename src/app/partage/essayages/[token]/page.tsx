import type { Metadata } from "next";
import { apercuProjet } from "@/lib/apercu-lien";
import { PresencePartage } from "@/components/partage/presence-partage";
import { ContenuEssayages } from "@/components/partage/contenu-essayages";
import { Logo } from "@/components/ui/logo";
import { resolvePartageToken } from "@/lib/partage/data";
import { projetNomPublic } from "@/lib/projets/types";
import { LangToggle } from "@/components/partage/lang-toggle";
import { t, parseLang } from "@/lib/i18n/partage";

export const dynamic = "force-dynamic";


export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const projet = await resolvePartageToken(token, "essayages");
  return apercuProjet(projet?.id, { quoi: "Essayages", description: "Le planning et les fiches des essayages.", robots: { index: false, follow: false } });
}

export default async function PartageEssayagesPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const lang = parseLang((await searchParams).lang);
  const projet = await resolvePartageToken(token, "essayages");

  if (!projet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t(lang, "lien_introuvable")}</h1>
        <p className="text-text-muted">{t(lang, "lien_invalide")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PresencePartage token={token} lang={lang} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Logo iconSize={44} />
        <LangToggle lang={lang} basePath={`/partage/essayages/${token}`} />
      </div>

      <div>
        <h1 className="text-2xl font-semibold">{projetNomPublic(projet)}</h1>
        <p className="mt-1 text-text-muted">{t(lang, "planning_essayages_jour")}</p>
      </div>

      <ContenuEssayages token={token} projet={projet} lang={lang} confirmesSeulement={projet.lienCostume} />
    </div>
  );
}
