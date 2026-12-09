import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/card";
import { BackLink } from "@/components/ui/back-link";
import { cn } from "@/lib/cn";

export type OngletAnnonce = "candidatures" | "annonce" | "diffuser";

// En-tête commun d'une annonce (fusion Annonces + Candidatures, proposition C du 09/12/2026) : titre, infos, puis trois
// onglets — 📥 Candidatures (le classeur de tri), 📄 L'annonce (contenu, questions, dates), 📣 Diffuser (lien public,
// texte, QR code, affiche). Un onglet n'apparaît que si le compte a accès à sa section (droits des assistant·es).
export function EnteteAnnonce({
  annonce,
  projetNom,
  infos,
  actif,
  nbCandidatures,
  aTrier,
  accesCandidatures,
  accesAnnonce,
  actions,
}: {
  annonce: { id: string; titre: string; statut: string; en_ligne?: boolean | null };
  projetNom: string | null;
  infos?: ReactNode;
  actif: OngletAnnonce;
  nbCandidatures: number;
  aTrier?: number | null;
  accesCandidatures: boolean;
  accesAnnonce: boolean;
  actions?: ReactNode;
}) {
  const onglets: { cle: OngletAnnonce; libelle: ReactNode; href: string; visible: boolean }[] = [
    {
      cle: "candidatures",
      libelle: (
        <>
          📥 Candidatures
          <span className="rounded-full bg-ink-raised-2 px-2 py-0.5 text-xs tabular-nums text-text">{nbCandidatures}</span>
          {!!aTrier && actif !== "candidatures" && <span className="text-xs font-medium text-text">· {aTrier} à trier</span>}
        </>
      ),
      href: `/candidatures?annonce_id=${annonce.id}`,
      visible: accesCandidatures,
    },
    { cle: "annonce", libelle: "📄 L'annonce", href: `/annonces/${annonce.id}`, visible: accesAnnonce },
    { cle: "diffuser", libelle: "📣 Diffuser", href: `/annonces/${annonce.id}?vue=diffuser`, visible: accesAnnonce },
  ];

  return (
    <div className="flex flex-col gap-3">
      <BackLink href={accesAnnonce ? "/annonces" : "/candidatures"} label="Toutes les annonces" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {projetNom && <p className="text-sm font-semibold uppercase tracking-wide text-text-muted">{projetNom}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 break-words text-3xl font-semibold">{annonce.titre}</h1>
            <Badge tone={annonce.statut === "ouverte" ? "turquoise" : "default"}>
              {annonce.statut === "ouverte" ? "Ouverte" : "Fermée"}
            </Badge>
            {annonce.en_ligne === false && <Badge tone="yellow">🙈 Masquée</Badge>}
          </div>
          {infos && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">{infos}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <nav aria-label="Rubriques de l'annonce" className="flex flex-wrap items-end gap-2 border-b-2 border-border-strong">
        {onglets
          .filter((o) => o.visible)
          .map((o) => {
            const estActif = o.cle === actif;
            return (
              <Link
                key={o.cle}
                href={o.href}
                aria-current={estActif ? "page" : undefined}
                className={cn(
                  "-mb-0.5 flex items-center gap-2 rounded-t-xl border-2 px-4 py-2.5 text-base font-semibold transition-colors",
                  estActif
                    ? "border-border-strong border-b-ink bg-ink text-text"
                    : "border-transparent text-text-muted hover:bg-ink-raised hover:text-text"
                )}
              >
                {o.libelle}
              </Link>
            );
          })}
      </nav>
    </div>
  );
}
