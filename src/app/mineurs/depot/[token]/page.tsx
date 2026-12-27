import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { bearerDossier, dossierContents } from "@/lib/minors/dossiers";
import { DepotPiece } from "@/components/minors/parents";
export const dynamic = "force-dynamic";
export const metadata = { title: "Dépôt de pièces — Booking Extras", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

const ETATS = {
  manquante: "✕ À déposer",
  recue: "👀 Reçu, en cours de vérification",
  validee: "✓ Validé",
  refusee: "✕ Refusé : merci de le déposer à nouveau",
} as const;
const STYLE = { manquante: "border-danger bg-danger/10", recue: "border-yellow bg-yellow/30", validee: "border-turquoise bg-turquoise/15", refusee: "border-danger bg-danger/10" } as const;

// Page des parents (lien privé) : la liste des documents demandés, où en est chacun, et une zone de dépôt par document.
export default async function MinorUploadPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const access = await bearerDossier(token, "upload"); if (!access) notFound();
  const content = await dossierContents(access.dossier);
  const moins16 = access.age !== null && access.age < 16;
  const pieces = [
    { key: "guardian_1", label: "Autorisation parentale signée", aide: "Une seule feuille, signée par les deux représentants légaux." },
    ...(moins16 ? content.requirements.map(r => ({ key: `extra_${r.id}`, label: r.label, aide: r.required ? "Obligatoire" : "Facultatif" })) : []),
  ].map(p => {
    const d = content.documents.find(x => x.source_key === p.key);
    const etat = !d || !d.storage_path || d.state === "requested" ? "manquante" as const : d.state === "refused" ? "refusee" as const : d.state === "validated" && d.validationCurrent ? "validee" as const : "recue" as const;
    return { ...p, etat };
  });
  const faits = pieces.filter(p => p.etat === "recue" || p.etat === "validee").length;
  const expire = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(new Date(access.link.expires_at));
  return <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10">
    <div>
      <h1 className="text-2xl font-semibold">Dossier de {access.child.prenom} {access.child.nom}</h1>
      <p className="mt-2">Déposez ici les documents demandés par l’équipe casting. Vous pouvez le faire en plusieurs fois : la page garde ce qui est déjà déposé.</p>
    </div>
    <p className="rounded-xl border-2 border-border-strong p-3 text-sm font-semibold">⚠️ Ce lien privé expire le {expire}. Passé cette date, demandez à l’équipe de le prolonger.</p>
    <p className="text-lg font-semibold">{faits} document{faits > 1 ? "s" : ""} déposé{faits > 1 ? "s" : ""} sur {pieces.length}</p>
    {pieces.map(p => <Card key={p.key} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{p.label}</h2>
        <span className={`rounded-md border-2 px-2 py-0.5 text-xs font-bold text-text ${STYLE[p.etat]}`}>{ETATS[p.etat]}</span>
      </div>
      <p className="text-sm text-text-muted">{p.aide}</p>
      {p.key === "guardian_1" && content.guardians && <ButtonLink variant="secondary" taille="petit" className="self-start" href={`/mineurs/depot/${token}/autorisation`}>🖨️ Télécharger l’autorisation pré-remplie à signer</ButtonLink>}
      {p.etat !== "validee" && <DepotPiece token={token} cle={p.key} deja={p.etat === "recue"} />}
    </Card>)}
    <Card className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Numéro de sécurité sociale de votre enfant</h2>
      <p className="text-sm">La production a besoin du numéro propre à votre enfant, pas du vôtre. Il figure en bas de l’« attestation de droits » téléchargeable depuis le compte ameli.fr du parent.</p>
      <a className="text-sm font-semibold underline" href="/documents/numero-secu-enfant-acfda.pdf" target="_blank" rel="noreferrer">📄 Marche à suivre détaillée (fiche de l’ACFDA)</a>
    </Card>
    <p className="text-sm text-text-muted">Le dépôt ne vaut pas validation : l’équipe vérifie chaque document. Aucun fichier n’est visible publiquement. Ne partagez pas ce lien.</p>
  </div>;
}
