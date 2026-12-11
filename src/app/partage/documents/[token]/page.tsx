import type { Metadata } from "next";
import { apercuProjet } from "@/lib/apercu-lien";
import { PresencePartage } from "@/components/partage/presence-partage";
import { Logo } from "@/components/ui/logo";
import { LangToggle } from "@/components/partage/lang-toggle";
import { resolveDocumentsShareToken } from "@/lib/partage/data";
import { ContenuDocuments } from "@/components/partage/contenu-documents";
import { formatDateShort } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { t, parseLang } from "@/lib/i18n/partage";

export const dynamic = "force-dynamic";


export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const share = await resolveDocumentsShareToken(token);
  return apercuProjet(share?.projet.id, { quoi: "Documents de tournage", description: "Trombis et fiches du tournage.", robots: { index: false, follow: false } });
}

export default async function PartageDocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string; apercu?: string; date?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const lang = parseLang(sp.lang);
  const share = await resolveDocumentsShareToken(token);

  if (!share) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t(lang, "lien_introuvable")}</h1>
        <p className="text-text-muted">{t(lang, "lien_invalide")}</p>
      </div>
    );
  }

  const { projet, dateLock } = share;

  return (
    <div className="flex flex-col gap-6">
      <PresencePartage token={token} lang={lang} />
      <div className="flex items-center justify-between gap-3">
        <Logo iconSize={44} />
        <LangToggle lang={lang} basePath={`/partage/documents/${token}`} otherParams={{ date: sp.date, apercu: sp.apercu === "1" ? "1" : undefined }} />
      </div>

      <div>
        <h1 className="text-2xl font-semibold">{projetNomPublic(projet)}</h1>
        <p className="mt-1 text-text-muted">
          {dateLock
            ? t(lang, "trombis_fiches_journee", { date: formatDateShort(dateLock) })
            : t(lang, "trombis_fiches_par_journee")}
        </p>
      </div>

      <ContenuDocuments token={token} share={share} lang={lang} apercu={sp.apercu === "1"} date={sp.date} />
    </div>
  );
}
