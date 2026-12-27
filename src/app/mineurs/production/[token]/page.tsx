import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { AnchorButton } from "@/components/ui/button";
import { createAdminClient } from "@/lib/supabase/admin";
import { dossierContents, signedMinorFile, tokenHash, type MinorDossier } from "@/lib/minors/dossiers";
import { ageOnDate, todayInParis } from "@/lib/minors/model";
import { nomComplet } from "@/lib/noms";
import { formatDateShort } from "@/lib/format-date";
import { DepotPiece } from "@/components/minors/parents";
import { ApercuPiece } from "@/components/minors/apercu-piece";
import { TempsTravailMineur } from "@/components/minors/temps-travail";
export const dynamic = "force-dynamic";
export const metadata = { title: "Dossiers des enfants — Booking Extras", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

const ETATS = { manquante: "✕ Manquante", recue: "👀 Reçue, en cours de vérification par le casting", validee: "✓ Validée", refusee: "✕ Refusée, à redéposer" } as const;
const STYLE = { manquante: "border-danger bg-danger/10", recue: "border-yellow bg-yellow/30", validee: "border-turquoise bg-turquoise/15", refusee: "border-danger bg-danger/10" } as const;
const pastille = "rounded-md border-2 px-2 py-0.5 text-xs font-bold text-text";

// Page de la production (lien privé du projet, sans compte) : tous les enfants, l'avancement de chaque dossier, le
// téléchargement des pièces et le dépôt d'une pièce manquante. Aucune validation ici, aucune coordonnée des parents.
export default async function ProductionMineurs({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const admin = createAdminClient();
  const { data: lien } = await admin.from("minor_project_links").select("projet_id,expires_at,revoked_at").eq("token_hash", tokenHash(token)).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!lien) notFound();
  const [{ data: projet }, { data: reglages }, { data: dossiers }] = await Promise.all([
    admin.from("projets").select("nom").eq("id", lien.projet_id).maybeSingle(),
    admin.from("minor_project_settings").select("tournage_debut,tournage_fin,commission_date").eq("projet_id", lien.projet_id).maybeSingle(),
    admin.from("minor_dossiers").select("*").eq("projet_id", lien.projet_id).returns<MinorDossier[]>(),
  ]);
  if (!projet) notFound();
  const { data: enfants } = dossiers?.length ? await admin.from("figurants").select("id,prenom,nom,date_naissance").in("id", dossiers.map(d => d.figurant_id)) : { data: [] };
  const enfantDe = new Map((enfants ?? []).map(e => [e.id, e]));
  const reference = reglages?.tournage_debut ?? todayInParis();
  const lignes = (await Promise.all((dossiers ?? []).map(async dossier => {
    const enfant = enfantDe.get(dossier.figurant_id);
    if (!enfant) return null;
    const content = await dossierContents(dossier);
    const age = ageOnDate(enfant.date_naissance, reference);
    const moins16 = (age ?? 18) < 16;
    const pieces = await Promise.all([
      { key: "guardian_1", label: "Autorisation parentale signée" },
      ...(moins16 ? content.requirements.filter(r => r.required).map(r => ({ key: `extra_${r.id}`, label: r.label })) : []),
    ].map(async p => {
      const d = content.documents.find(x => x.source_key === p.key);
      const etat = !d || !d.storage_path || d.state === "requested" ? "manquante" as const : d.state === "refused" ? "refusee" as const : d.state === "validated" && d.validationCurrent ? "validee" as const : "recue" as const;
      return { ...p, etat, fichier: d?.filename ?? null, url: d?.storage_path && etat !== "refusee" ? await signedMinorFile(d.storage_path) : null };
    }));
    return { dossier, enfant, age, moins16, pieces, complet: pieces.every(p => p.etat === "validee") };
  }))).filter(l => l !== null).sort((a, b) => a.enfant.nom.localeCompare(b.enfant.nom, "fr") || a.enfant.prenom.localeCompare(b.enfant.prenom, "fr"));
  const complets = lignes.filter(l => l.complet).length;
  const expire = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(new Date(lien.expires_at));

  return <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-10">
    <div>
      <h1 className="text-3xl font-semibold">Dossiers des enfants — {projet.nom}</h1>
      <p className="mt-2 text-sm">Accès privé réservé à la production. Vous pouvez télécharger les pièces et déposer une pièce manquante ; la vérification et la validation sont faites par l’équipe casting.</p>
    </div>
    <Card className="flex flex-col gap-1 text-sm">
      <p className="text-lg font-semibold">{complets} dossier{complets > 1 ? "s" : ""} complet{complets > 1 ? "s" : ""} sur {lignes.length}</p>
      {reglages?.tournage_debut && reglages.tournage_fin && <p>Tournage du {formatDateShort(reglages.tournage_debut)} au {formatDateShort(reglages.tournage_fin)}</p>}
      {reglages?.commission_date && <p>Commission DRIEETS : {formatDateShort(reglages.commission_date)}</p>}
      <p className="font-semibold">⚠️ Ce lien expire le {expire}. Les téléchargements sont valables une minute : rechargez la page si besoin.</p>
    </Card>
    {lignes.length === 0 && <p>Aucun enfant dans ce projet pour l’instant.</p>}
    {lignes.map(l => <Card key={l.dossier.id} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">{nomComplet(l.enfant)}</h2>
          <p className="text-sm text-text-muted">{l.age !== null ? `${l.age} ans au début du tournage · ` : ""}{l.moins16 ? "moins de 16 ans : dossier DRIEETS" : "16-17 ans : autorisation parentale seulement"}{l.dossier.role_label ? ` · ${l.dossier.role_label}` : ""}{l.dossier.cachet_info ? ` · ${l.dossier.cachet_info}` : ""}</p>
        </div>
        <span className={`${pastille} ${l.complet ? STYLE.validee : STYLE.manquante}`}>{l.complet ? "✓ Dossier complet" : `✕ Incomplet · ${l.pieces.filter(p => p.etat === "validee").length} pièce(s) validée(s) sur ${l.pieces.length}`}</span>
      </div>
      <TempsTravailMineur naissance={l.enfant.date_naissance} date={reference} />
      {l.pieces.map(p => <div key={p.key} className="flex flex-col gap-2 rounded-xl border-2 border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{p.label}</h3>
          <span className={`${pastille} ${STYLE[p.etat]}`}>{ETATS[p.etat]}</span>
        </div>
        {p.url && <ApercuPiece dossierId={l.dossier.id} token={token} cle={p.key} titre={`${p.label} — ${nomComplet(l.enfant)}`} />}
        {p.url && <AnchorButton variant="secondary" taille="petit" className="self-start" href={p.url} referrerPolicy="no-referrer">⬇️ Télécharger {p.fichier ?? "la pièce"}</AnchorButton>}
        {p.etat !== "validee" && <DepotPiece token={token} cle={p.key} deja={p.etat === "recue"} dossierProduction={l.dossier.id} />}
      </div>)}
    </Card>)}
    <p className="text-sm text-text-muted">Ne transmettez ni ce lien ni les pièces à une personne non autorisée. L’équipe casting peut couper ce lien à tout moment.</p>
  </div>;
}
