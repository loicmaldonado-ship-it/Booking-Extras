import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCurrentProfile, requireProjetAccess } from "@/lib/auth/session";
import { hasSectionAccess } from "@/lib/auth/sections";
import { ageOnDate, todayInParis } from "@/lib/minors/model";
import { completerChoix } from "@/lib/figurants/choix";
import { nomComplet } from "@/lib/noms";
import { formatDateShort } from "@/lib/format-date";
import { staffDossier, dossierContents, signedMinorFile, type MinorDossier, type MinorRequirement } from "@/lib/minors/dossiers";
import { MODELES_DRIEETS, PAGE_DRIEETS, type Commission } from "@/lib/minors/commissions";
import { isOwner } from "@/lib/auth/owner";
import { ApercuPiece } from "@/components/minors/apercu-piece";
import { CreerEnfant, LienProduction, SuiviLienParents } from "@/components/minors/parents";
import { etatLien, type LienParents } from "@/lib/minors/lien-parents";
import { tempsTravail } from "@/lib/minors/temps-travail";
import { TempsTravailMineur } from "@/components/minors/temps-travail";
import { CalendrierCommissions } from "@/components/minors/calendrier-commissions";
import { PIECES_COURANTES, resumeDossier, type EtatPiece } from "@/lib/minors/pieces";
import {
  CreateMinorDossierForm,
  MinorAutrePieceForm,
  MinorGuardiansForm,
  MinorLinkForm,
  MinorPiecesCases,
  MinorProjectSettingsForm,
  MinorReviewForm,
  MinorRoleForm,
} from "@/components/minors/dossier-forms";
import { AnchorButton, ButtonLink } from "@/components/ui/button";
import { AvisCommission } from "@/components/minors/avis-commission";
import { commissionPassee } from "@/lib/minors/seize-ans-regles";
export const dynamic = "force-dynamic";

const ETATS: Record<EtatPiece, string> = {
  manquante: "✕ Manquante",
  a_verifier: "👀 Reçue, à vérifier",
  validee: "✓ Validée",
  refusee: "✕ Refusée, à redéposer",
  a_revalider: "↻ À revalider (coordonnées modifiées ou pièce expirée)",
};
// Texte noir sur fond clair + contour : l'état se lit au mot et au symbole, pas à la couleur.
const ETAT_STYLE: Record<EtatPiece, string> = {
  manquante: "border-danger bg-danger/10",
  a_verifier: "border-yellow bg-yellow/30",
  validee: "border-turquoise bg-turquoise/15",
  refusee: "border-danger bg-danger/10",
  a_revalider: "border-yellow bg-yellow/30",
};
const pastille = "rounded-md border-2 px-2 py-0.5 text-xs font-bold text-text";

export default async function MinorProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ enfant?: string }> }) {
  const { id } = await params;
  const actor = await getCurrentProfile(); if (!hasSectionAccess(actor, "/mineurs")) notFound();
  await requireProjetAccess(id);
  const admin = createAdminClient();
  const { data: project } = await admin.from("projets").select("id,nom").eq("id", id).maybeSingle(); if (!project) notFound();
  const today = todayInParis();
  const supabase = await createServerSupabaseClient();
  const [dossierResult, peopleResult, reglagesResult, piecesResult, commissionsResult, calendrierResult] = await Promise.all([
    admin.from("minor_dossiers").select("*").eq("projet_id", id).order("created_at").returns<MinorDossier[]>(),
    supabase.from("figurants").select("id,prenom,nom,date_naissance").eq("est_comedien", false).gte("date_naissance", `${Number(today.slice(0, 4)) - 18}-01-01`).order("nom").limit(1000),
    admin.from("minor_project_settings").select("tournage_debut,tournage_fin,commission_date").eq("projet_id", id).maybeSingle(),
    admin.from("minor_requirements").select("id,label,required,active").eq("projet_id", id).eq("active", true).order("created_at").returns<MinorRequirement[]>(),
    admin.from("minor_commission_dates").select("zone,reunion,butoir").order("reunion").returns<Commission[]>(),
    admin.from("minor_commission_calendar").select("url").maybeSingle(),
  ]);
  // Calendrier des commissions : on ne propose que les réunions de l'année en cours et des suivantes.
  const toutesCommissions = commissionsResult.data ?? [];
  const commissions = toutesCommissions.filter(c => c.reunion.slice(0, 4) >= today.slice(0, 4) || c.reunion === reglagesResult.data?.commission_date);
  if (dossierResult.error || peopleResult.error || reglagesResult.error || piecesResult.error || commissionsResult.error) throw new Error("Liste des dossiers temporairement indisponible.");
  const dossiers = dossierResult.data ?? [];
  const reglages = reglagesResult.data;
  const piecesProjet = piecesResult.data ?? [];
  const reglagesComplets = !!reglages?.tournage_debut && !!reglages.tournage_fin;
  const reference = reglages?.tournage_debut ?? today;

  const peopleRows = await completerChoix(peopleResult.data, actor, (c) => ({ id: c.id, prenom: c.prenom, nom: c.nom, date_naissance: c.date_naissance as string }));
  const profiles = peopleRows.filter(p => { const age = ageOnDate(p.date_naissance); return age !== null && age < 18; });
  const dejaOuverts = new Set(dossiers.map(d => d.figurant_id));

  // Documents à fournir : les courants en cases à cocher, puis ceux ajoutés à la main (cochés).
  const actifs = new Set(piecesProjet.map(p => p.label));
  const courants = new Set<string>(PIECES_COURANTES);
  const cases = [
    ...PIECES_COURANTES.map(label => ({ label, coche: actifs.has(label) })),
    ...[...actifs].filter(label => !courants.has(label)).map(label => ({ label, coche: true })),
  ];

  // Un état par enfant : ce qui manque, ce qui attend une vérification.
  const { data: enfants } = dossiers.length
    ? await supabase.from("figurants").select("id,prenom,nom,date_naissance").in("id", dossiers.map(d => d.figurant_id))
    : { data: [] as { id: string; prenom: string; nom: string; date_naissance: string | null }[] };
  // Lien de dépôt des parents, par dossier : le plus récent qui n'a pas été coupé.
  const { data: liens } = dossiers.length
    ? await admin.from("minor_links").select("dossier_id,sent_at,sent_count,expires_at,created_at").in("dossier_id", dossiers.map(d => d.id)).in("kind", ["guardian_1", "guardian_2"]).is("revoked_at", null).order("created_at", { ascending: false })
    : { data: [] as { dossier_id: string; sent_at: string | null; sent_count: number; expires_at: string; created_at: string }[] };
  const maintenant = new Date().toISOString();
  const lienDe = new Map<string, LienParents>();
  for (const l of liens ?? []) if (!lienDe.has(l.dossier_id)) lienDe.set(l.dossier_id, { sent_at: l.sent_at, sent_count: l.sent_count, expires_at: l.expires_at, expire: l.expires_at <= maintenant });
  const { data: lienProduction } = await admin.from("minor_project_links").select("expires_at").eq("projet_id", id).is("revoked_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const enfantDe = new Map((enfants ?? []).map(e => [e.id, e]));
  const lignes = (await Promise.all(dossiers.map(async dossier => {
    const enfant = enfantDe.get(dossier.figurant_id);
    const content = await dossierContents(dossier);
    const age = ageOnDate(enfant?.date_naissance, reference);
    const moins16 = (age ?? 18) < 16;
    const dispense2 = !!content.guardians && "absence_reason" in content.guardians.second;
    // Une seule autorisation par enfant (modèle DRIEETS) : la même feuille, signée par les deux représentants.
    const items = [
      { key: "guardian_1", label: dispense2 ? "Autorisation parentale signée" : "Autorisation parentale signée par les deux représentants" },
      ...(moins16 ? content.requirements.filter(r => r.required).map(r => ({ key: `extra_${r.id}`, label: r.label })) : []),
    ];
    const pieces = items.map(item => {
      const document = content.documents.find(d => d.source_key === item.key);
      const etat: EtatPiece = !document || document.state === "requested" || !document.storage_path ? "manquante"
        : document.state === "received" ? "a_verifier"
        : document.state === "refused" ? "refusee"
        : document.validationCurrent ? "validee" : "a_revalider";
      return { ...item, etat, document };
    });
    const resume = resumeDossier({
      representantsComplets: !!content.guardians,
      reglagesComplets: reglagesComplets && (!moins16 || !!reglages?.commission_date),
      pieces,
    });
    const recus = pieces.filter(p => p.etat === "a_verifier" || p.etat === "validee").length;
    return { dossier, enfant, content, age, moins16, pieces, resume, recus, lien: lienDe.get(dossier.id) ?? null };
  }))).sort((a, b) => (a.enfant?.nom ?? "").localeCompare(b.enfant?.nom ?? "", "fr") || (a.enfant?.prenom ?? "").localeCompare(b.enfant?.prenom ?? "", "fr"));

  const requested = (await searchParams).enfant;
  const ouverte = lignes.find(l => l.dossier.figurant_id === requested);
  const access = ouverte ? await staffDossier(ouverte.dossier.id) : null;
  const fileUrls = ouverte && access
    ? new Map(await Promise.all(ouverte.content.documents.filter(d => d.storage_path).map(async d => [d.id, await signedMinorFile(d.storage_path!)] as const)))
    : new Map<string, string | null>();
  const nbComplets = lignes.filter(l => l.resume.complet).length;

  return <div className="flex max-w-5xl flex-col gap-6">
    <ButtonLink variant="ghost" taille="petit" className="self-start" href={`/projets/${id}`}>← {project.nom}</ButtonLink>
    <div>
      <h1 className="text-3xl font-semibold">Mineurs / DRIEETS</h1>
      <p className="mt-2 text-sm text-text-muted">Règle le projet une fois, puis suis le dossier de chaque enfant. Un enfant peut être ajouté à une journée de booking avant que son dossier soit complet : la journée et sa fiche le signalent tant qu’il manque quelque chose, et la fenêtre d’envoi des convocations le rappelle. Rien n’est refusé : à toi de vérifier avant de convoquer.</p>
    </div>

    <Card className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-semibold">⚙️ Réglages du projet</h2>
        <p className="mt-1 text-sm text-text-muted">Valables pour tous les enfants de {project.nom}.</p>
      </div>
      <section className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">Période de tournage et commission</h3>
        <MinorProjectSettingsForm key={JSON.stringify([reglages, commissions])} project={id} reglages={reglages} commissions={commissions}
          outils={isOwner(actor) ? <CalendrierCommissions commissions={toutesCommissions} calendrierUrl={calendrierResult.data?.url ?? null} /> : undefined} />
        {!reglagesComplets && <p className="text-sm font-semibold">⚠️ Sans période de tournage, aucun dossier ne peut être complet.</p>}
      </section>
      <section className="flex flex-col gap-3 border-t-2 border-border pt-5">
        <div>
          <h3 className="text-base font-semibold">Documents à fournir</h3>
          <p className="mt-1 text-sm text-text-muted">L’autorisation parentale, une seule feuille signée par les deux représentants, est toujours demandée, à tout âge. Coche ce qu’il faut en plus pour les moins de 16 ans (dossier DRIEETS) ; de 16 à 17 ans, seule l’autorisation est demandée.</p>
        </div>
        <MinorPiecesCases key={cases.map(c => `${c.label}:${c.coche}`).join("|")} project={id} pieces={cases} />
        <MinorAutrePieceForm project={id} />
      </section>
      <section className="flex flex-col gap-2 border-t-2 border-border pt-5">
        <h3 className="text-base font-semibold">Modèles officiels de la DRIEETS</h3>
        <p className="text-sm text-text-muted">À transmettre aux parents, à l’école ou au médecin. L’autorisation parentale se pré-remplit toute seule dans le dossier de chaque enfant.</p>
        <ul className="flex flex-col gap-1 text-sm">{MODELES_DRIEETS.map(m => <li key={m.url}><a className="font-semibold underline" href={m.url} target="_blank" rel="noreferrer">⬇️ {m.label}</a></li>)}</ul>
        <a className="text-sm font-semibold underline" href={PAGE_DRIEETS} target="_blank" rel="noreferrer">Page de la DRIEETS : dépôt en ligne par département ↗</a>
      </section>
    </Card>

    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">🧒 Enfants du projet</h2>
        {lignes.length > 0 && <p className="text-sm font-semibold">{nbComplets} dossier{nbComplets > 1 ? "s" : ""} complet{nbComplets > 1 ? "s" : ""} sur {lignes.length}</p>}
      </div>
      {lignes.length === 0 && <p className="text-sm text-text-muted">Aucun enfant pour l’instant. Ajoute le premier ci-dessous.</p>}
      <ul className="flex flex-col gap-3">{lignes.map(l => {
        const estOuvert = ouverte?.dossier.id === l.dossier.id;
        return <li key={l.dossier.id} className={`flex flex-col gap-2 rounded-2xl border-2 p-4 ${estOuvert ? "border-border-strong bg-ink" : "border-border bg-ink/70"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lg font-semibold">{l.enfant ? nomComplet(l.enfant) : "Profil non visible"}</p>
              <p className="text-sm text-text-muted">{l.age !== null ? `${l.age} ans au début du tournage · ` : ""}{l.moins16 ? "moins de 16 ans : dossier DRIEETS" : "16-17 ans : autorisation parentale seulement"}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${pastille} ${l.resume.complet ? ETAT_STYLE.validee : l.resume.manque.length > 0 ? ETAT_STYLE.manquante : ETAT_STYLE.a_verifier}`}>
                {l.resume.complet ? "✓ Complet" : l.resume.manque.length > 0 ? `✕ Incomplet · ${l.resume.manque.length} à fournir` : "👀 Tout est reçu, à vérifier"}
              </span>
              {l.resume.aVerifier > 0 && l.resume.manque.length > 0 && <span className={`${pastille} ${ETAT_STYLE.a_verifier}`}>👀 {l.resume.aVerifier} à vérifier</span>}
              {estOuvert
                ? <ButtonLink variant="secondary" taille="petit" href={`/projets/${id}/mineurs`}>▲ Fermer</ButtonLink>
                : <ButtonLink variant="secondary" taille="petit" href={`/projets/${id}/mineurs?enfant=${l.dossier.figurant_id}#dossier`}>Ouvrir le dossier ▾</ButtonLink>}
            </div>
          </div>
          <p className="text-sm"><span className="font-semibold">📎 {l.recus} document{l.recus > 1 ? "s" : ""} reçu{l.recus > 1 ? "s" : ""} sur {l.pieces.length}</span> · {etatLien(l.lien)}</p>
          {l.resume.manque.length > 0 && <p className="text-sm"><span className="font-semibold">Il manque :</span> {l.resume.manque.join(" · ")}</p>}
          {tempsTravail(l.age) && <p className="text-sm"><span className="font-semibold">⏱️ Temps de tournage :</span> {tempsTravail(l.age)!.court}</p>}
          {l.moins16 && <AvisCommission key={`${l.dossier.commission_date}:${l.dossier.commission_avis ?? ""}`} dossierId={l.dossier.id} avis={l.dossier.commission_avis ?? null}
            dateCommission={l.dossier.commission_date ? formatDateShort(l.dossier.commission_date) : null} passee={commissionPassee(l.dossier.commission_date, today)} />}
        </li>;
      })}</ul>
      <div className="flex flex-col gap-2 border-t-2 border-border pt-4">
        <h3 className="text-base font-semibold">＋ Ajouter un enfant</h3>
        <CreateMinorDossierForm project={id} profiles={profiles.filter(p => !dejaOuverts.has(p.id)).map(p => ({ id: p.id, label: nomComplet(p) }))} />
        <p className="text-xs text-text-muted">Si l’enfant n’apparaît pas, complète sa date de naissance dans Base Profils.</p>
        <CreerEnfant project={id} />
      </div>
    </Card>

    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-semibold">🎬 Lien pour la production</h2>
        <p className="mt-1 text-sm text-text-muted">Un seul lien pour tout le projet : la production voit tous les enfants, où en est chaque dossier, télécharge les pièces et peut déposer une pièce manquante. Elle ne valide rien : la vérification reste à ton équipe.</p>
      </div>
      <LienProduction project={id} lien={lienProduction ? { expires_at: lienProduction.expires_at, expire: lienProduction.expires_at <= maintenant } : null} />
    </Card>

    {ouverte && access && <Card id="dossier" className="flex scroll-mt-24 flex-col gap-6 border-2 border-border-strong">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Dossier de {nomComplet(access.child)}</h2>
          <p className="mt-1 text-sm text-text-muted">
            {reglagesComplets ? `Tournage du ${formatDateShort(reglages!.tournage_debut!)} au ${formatDateShort(reglages!.tournage_fin!)}` : "Période de tournage à régler plus haut"}
            {ouverte.moins16 ? ` · Commission DRIEETS : ${reglages?.commission_date ? formatDateShort(reglages.commission_date) : "à régler plus haut"}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink variant="secondary" taille="petit" href={`/figurants/${access.child.id}`}>Fiche de l’enfant</ButtonLink>
          <ButtonLink variant="secondary" taille="petit" href={`/projets/${id}/mineurs`}>▲ Fermer</ButtonLink>
        </div>
      </div>

      <TempsTravailMineur naissance={access.child.date_naissance} date={reference} />
      <section className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold">Pièces et autorisations</h3>
        {ouverte.pieces.map(piece => {
          const document = piece.document;
          const numero = piece.key === "guardian_1" ? 1 : null;
          return <div key={piece.key} className="flex flex-col gap-3 rounded-xl border-2 border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold">{piece.label}</h4>
              <span className={`${pastille} ${ETAT_STYLE[piece.etat]}`}>{ETATS[piece.etat]}</span>
            </div>
            {document?.valid_until && <p className="text-sm">Valable jusqu’au {formatDateShort(document.valid_until)}</p>}
            {numero && <ButtonLink variant="secondary" taille="petit" className="self-start" href={`/projets/${id}/mineurs/${access.dossier.id}/autorisation`}>🖨️ Autorisation pré-remplie (modèle DRIEETS) à faire signer</ButtonLink>}
            {document?.storage_path && <>
              {fileUrls.get(document.id) && <ApercuPiece dossierId={access.dossier.id} documentId={document.id} titre={piece.label} />}
              {fileUrls.get(document.id) && <AnchorButton variant="secondary" taille="petit" className="self-start" href={fileUrls.get(document.id)!} referrerPolicy="no-referrer">⬇️ Télécharger {document.filename ?? "la pièce"}</AnchorButton>}
              <p className="text-xs text-text-muted">Le téléchargement est valable une minute : recharge la page si besoin. Lis la pièce et vérifie la signature avant de valider.</p>
              <MinorReviewForm key={`${document.id}:${document.state}:${document.internal_note}:${document.valid_until}:${document.storage_path}:${document.current_guardian_fingerprint}`} document={document} dossierId={access.dossier.id} />
            </>}
          </div>;
        })}
        {(() => { const ancienne = ouverte.content.documents.find(d => d.source_key === "guardian_2" && d.storage_path); return ancienne && fileUrls.get(ancienne.id) ? <div className="flex flex-col gap-2 rounded-xl border-2 border-border p-4">
          <h4 className="font-semibold">Ancienne autorisation du représentant 2</h4>
          <p className="text-sm text-text-muted">Déposée avant le passage à une seule autorisation. Elle ne compte plus dans le dossier, mais reste consultable.</p>
          <AnchorButton variant="secondary" taille="petit" className="self-start" href={fileUrls.get(ancienne.id)!} referrerPolicy="no-referrer">⬇️ Télécharger {ancienne.filename ?? "la pièce"}</AnchorButton>
        </div> : null; })()}
        {ouverte.moins16 && <ButtonLink variant="secondary" taille="petit" className="self-start" href={`/projets/${id}/mineurs/${access.dossier.id}/dossier`}>🖨️ Récapitulatif du dossier DRIEETS</ButtonLink>}
      </section>

      <section className="flex flex-col gap-3 border-t-2 border-border pt-5">
        <h3 className="text-lg font-semibold">✉️ Lien de dépôt des parents</h3>
        <p className="text-sm text-text-muted">Le mail part aux deux représentants avec le lien, la liste des documents et la fiche sur le numéro de sécurité sociale de l’enfant. Les parents déposent au fur et à mesure ; le lien dure 7 jours et s’allonge d’ici.</p>
        <SuiviLienParents dossierId={access.dossier.id} lien={ouverte.lien} parents={ouverte.content.guardians ? [nomComplet(ouverte.content.guardians.first), ...("absence_reason" in ouverte.content.guardians.second ? [] : [nomComplet(ouverte.content.guardians.second)])] : []} />
      </section>

      <section className="flex flex-col gap-3 border-t-2 border-border pt-5">
        <h3 className="text-lg font-semibold">Autres liens</h3>
        <p className="text-sm text-text-muted">Un lien à copier toi-même : un lien de dépôt sans mail, ou l’ancien lien production limité à cet enfant (pièces validées seulement). Valable 7 jours.</p>
        <MinorLinkForm dossierId={access.dossier.id} />
      </section>

      <section className="flex flex-col gap-3 border-t-2 border-border pt-5">
        <h3 className="text-lg font-semibold">Fonction et cachet</h3>
        <MinorRoleForm key={`${access.dossier.role_label}:${access.dossier.cachet_info}`} dossier={access.dossier} />
      </section>

      <section className="border-t-2 border-border pt-5">
        <MinorGuardiansForm key={JSON.stringify(ouverte.content.guardians)} dossierId={access.dossier.id} birth={access.child.date_naissance ?? ""} initial={ouverte.content.guardians} />
        <p className="mt-2 text-xs text-text-muted">Modifier les coordonnées d’un représentant annule la validation de l’autorisation : elle devra être revalidée.</p>
      </section>
    </Card>}
  </div>;
}
