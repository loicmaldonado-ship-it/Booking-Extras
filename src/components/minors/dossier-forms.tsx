"use client";
import { useConfirmation, type DemandeConfirmation } from "@/components/ui/confirmation";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { GuardianFields } from "./guardian-fields";
import type { GuardiansData } from "@/lib/minors/model";
import type { MinorDossier, MinorDocument, MinorRequirement } from "@/lib/minors/dossiers";
import { createMinorDossier, saveMinorDates, saveMinorProjectSettings, saveMinorRole, toggleMinorRequirement, saveMinorGuardians, addMinorRequirement, createMinorLink, revokeMinorLinks, reviewMinorDocument, deleteMinorDocument, deactivateMinorRequirement, uploadMinorDocument, type MinorResult } from "@/lib/minors/actions";
import { ZONES_COMMISSION, commissionDu, commissionsDe, type Commission, type ZoneCommission } from "@/lib/minors/commissions";
import { PRECISIONS_PIECES } from "@/lib/minors/pieces";
const dateLongue = (v: string) => new Date(`${v}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function ActionForm({ action, label, children, secondaire = false }: { action: (prev: unknown, fd: FormData) => Promise<MinorResult>; label: string; children: ReactNode; secondaire?: boolean }) {
  const [state, submit, pending] = useActionState(action, {} as MinorResult);
  return <form action={submit} className="flex flex-col gap-3">{children}
    <Button type="submit" variant={secondaire ? "secondary" : undefined} className="self-start" disabled={pending}>{pending ? "Enregistrement…" : label}</Button>
    {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
    {state.success && <p role="status" className="text-sm">{state.success}</p>}
    {state.url && <div className="break-all rounded border border-border p-3 text-sm"><a className="text-coral underline" href={state.url}>{state.url}</a><p>Copier ce lien privé vers le destinataire prévu. Ne pas le publier.</p></div>}
  </form>;
}
export function MinorActionButton({ action, children, confirmation }: { action: () => Promise<MinorResult>; children: ReactNode; confirmation?: DemandeConfirmation }) {
  const [state, setState] = useState<MinorResult>({}); const [pending, start] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  return <div>{fenetre}<Button variant="secondary" disabled={pending} onClick={async () => { if (confirmation && !(await confirmer(confirmation))) return; start(async () => { try { setState(await action()); } catch { setState({ error: "Opération interrompue. Recharge puis réessaie." }); } }); }}>{pending ? "En cours…" : children}</Button>{(state.error || state.success) && <p role={state.error ? "alert" : "status"} className="mt-2 text-sm">{state.error ?? state.success}</p>}</div>;
}
export function CreateMinorDossierForm({ project, profiles }: { project: string; profiles: { id: string; label: string }[] }) {
  return <ActionForm action={createMinorDossier.bind(null, project)} label="Ouvrir le dossier"><Field label="Enfant" required><Select name="figurant_id" required defaultValue=""><option value="" disabled>Choisir un profil mineur</option>{profiles.map(child => <option key={child.id} value={child.id}>{child.label}</option>)}</Select></Field></ActionForm>;
}
export function MinorDatesForm({ dossier }: { dossier: MinorDossier }) {
  return <ActionForm action={saveMinorDates.bind(null, dossier.id)} label="Enregistrer les dates"><div className="grid gap-3 sm:grid-cols-3">
    <Field label="Début du tournage"><Input type="date" name="tournage_debut" defaultValue={dossier.tournage_debut ?? ""} /></Field>
    <Field label="Fin du tournage"><Input type="date" name="tournage_fin" defaultValue={dossier.tournage_fin ?? ""} /></Field>
    <Field label="Commission DRIEETS"><Input type="date" name="commission_date" defaultValue={dossier.commission_date ?? ""} /></Field>
  </div><Field label="Fonction ou rôle prévu"><Input name="role_label" maxLength={200} defaultValue={dossier.role_label ?? ""} /></Field><Field label="Cachet et conditions de rémunération prévus"><Input name="cachet_info" maxLength={400} defaultValue={dossier.cachet_info ?? ""} /></Field></ActionForm>;
}
export function MinorGuardiansForm({ dossierId, birth, initial }: { dossierId: string; birth: string; initial?: GuardiansData }) {
  return <ActionForm action={saveMinorGuardians.bind(null, dossierId)} label="Enregistrer les représentants"><GuardianFields birth={birth} initial={initial} /></ActionForm>;
}
export function MinorRequirementForm({ project }: { project: string }) {
  return <ActionForm action={addMinorRequirement.bind(null, project)} label="Ajouter une pièce pour ce projet"><Field label="Intitulé de la pièce" required><Input name="label" required maxLength={200} placeholder="Ex. certificat demandé par la commission" /></Field><label className="flex gap-2 text-sm"><input type="checkbox" name="required" defaultChecked />Obligatoire pour compléter les dossiers de ce projet</label></ActionForm>;
}
export function RemoveMinorRequirement({ project, id }: { project: string; id: string }) { return <MinorActionButton action={deactivateMinorRequirement.bind(null, project, id)} confirmation={{ titre: "Retirer cette pièce des dossiers du projet ?", bouton: "Oui, retirer", reversible: true }}>Retirer cette exigence</MinorActionButton>; }
export function MinorLinkForm({ dossierId }: { dossierId: string }) {
  return <div className="flex flex-col gap-4"><ActionForm action={createMinorLink.bind(null, dossierId)} label="Créer le lien privé"><Field label="Destinataire"><Select name="kind"><option value="guardian_1">Représentant 1 — dépôt</option><option value="guardian_2">Représentant 2 — dépôt</option><option value="production">Production — téléchargement des pièces validées</option></Select></Field></ActionForm><MinorActionButton action={revokeMinorLinks.bind(null, dossierId)} confirmation={{ titre: "Révoquer tous les liens de ce dossier ?", detail: "Les représentants et la production ne pourront plus ouvrir les liens déjà envoyés.", bouton: "Oui, révoquer les liens", reversible: true }}>Révoquer tous les liens de ce dossier</MinorActionButton></div>;
}
export function MinorReviewForm({ document, dossierId }: { document: MinorDocument; dossierId: string }) {
  return <div className="flex flex-col gap-3"><ActionForm action={reviewMinorDocument.bind(null, dossierId, document.id, document.storage_path, document.current_guardian_fingerprint ?? null)} label="Enregistrer la vérification"><Field label="Commentaire interne (non partagé)"><Input name="internal_note" maxLength={2000} defaultValue={document.internal_note ?? ""} /></Field><Field label="Résultat de la vérification"><Select name="state" defaultValue={document.state === "requested" ? "received" : document.state}><option value="received">Reçue, à vérifier</option><option value="validated">Validée après lecture et vérification de la signature</option><option value="refused">Refusée</option></Select></Field><Field label="Valable jusqu’au (si la pièce expire)"><Input type="date" name="valid_until" defaultValue={document.valid_until ?? ""} /></Field></ActionForm><MinorActionButton action={deleteMinorDocument.bind(null, dossierId, document.id)} confirmation={{ titre: "Supprimer ce fichier ?", detail: "Sa validation est annulée : la pièce devra être déposée de nouveau." }}>Supprimer le fichier et annuler sa validation</MinorActionButton></div>;
}
export function MinorUploadForm({ token, requirements }: { token: string; requirements: MinorRequirement[] }) {
  return <ActionForm action={uploadMinorDocument.bind(null, token)} label="Déposer le fichier"><Field label="Pièce à déposer" required><Select name="source_key" defaultValue="guardian_1"><option value="guardian_1">Autorisation parentale signée (une seule feuille, signée par les deux représentants)</option>{requirements.map(r => <option key={r.id} value={`extra_${r.id}`}>{r.label}{r.required ? " — obligatoire" : " — facultative"}</option>)}</Select></Field><Field label="Fichier PDF ou photo (10 Mo maximum)" required><Input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required /></Field><p className="text-sm text-text-muted">Un nouveau dépôt remplace la pièce précédente et annule sa validation. Aucun fichier n’est visible publiquement.</p></ActionForm>;
}

// ——— Nouvel écran (27/12/2026) : réglages du projet, documents en cases à cocher ———
export function MinorProjectSettingsForm({ project, reglages, commissions, outils }: { project: string; reglages: { tournage_debut: string | null; tournage_fin: string | null; commission_date: string | null } | null; commissions: Commission[]; outils?: ReactNode }) {
  const initiale = reglages?.commission_date ?? "";
  const [commission, setCommission] = useState(initiale);
  const [zone, setZone] = useState<ZoneCommission>(commissionDu(commissions, initiale)?.zone ?? "idf");
  const officielle = commissionDu(commissions, commission, zone) ?? commissionDu(commissions, commission);
  const aVenir = commissionsDe(commissions, zone);
  return <ActionForm action={saveMinorProjectSettings.bind(null, project)} label="Enregistrer les réglages"><div className="flex flex-col gap-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Début du tournage"><Input type="date" name="tournage_debut" defaultValue={reglages?.tournage_debut ?? ""} /></Field>
      <Field label="Fin du tournage"><Input type="date" name="tournage_fin" defaultValue={reglages?.tournage_fin ?? ""} /></Field>
    </div>
    <div className="flex flex-col gap-3 rounded-xl border-2 border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">Commission DRIEETS — calendrier officiel</p>{outils}</div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Département du siège de la société de production">{ZONES_COMMISSION.map(z =>
        <button key={z.zone} type="button" aria-pressed={zone === z.zone} onClick={() => setZone(z.zone)} className={`rounded-full border-2 px-3 py-1.5 text-sm font-semibold ${zone === z.zone ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink"}`}>{z.label}</button>)}</div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{aVenir.map(c => { const choisie = commission === c.reunion; return <li key={c.reunion}>
        <button type="button" aria-pressed={choisie} onClick={() => setCommission(c.reunion)} className={`flex w-full flex-col rounded-xl border-2 px-3 py-2 text-left text-sm ${choisie ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink"}`}>
          <span className="font-semibold">{dateLongue(c.reunion)}</span>
          <span className="text-xs">Dépôt avant le {dateLongue(c.butoir)}</span>
        </button></li>; })}</ul>
      <Field label="Date de commission retenue (modifiable à la main)"><Input type="date" name="commission_date" value={commission} onChange={e => setCommission(e.target.value)} /></Field>
      <p className="text-sm font-semibold">{!commission ? "Aucune commission choisie." : officielle ? `Dossier complet à déposer au plus tard le ${dateLongue(officielle.butoir)}. Les dossiers incomplets ne sont pas présentés en commission.` : "⚠️ Cette date ne figure pas au calendrier officiel enregistré : vérifie-la."}</p>
    </div>
  </div></ActionForm>;
}
export function MinorRoleForm({ dossier }: { dossier: MinorDossier }) {
  return <ActionForm action={saveMinorRole.bind(null, dossier.id)} label="Enregistrer" secondaire><div className="grid gap-3 sm:grid-cols-2">
    <Field label="Fonction ou rôle prévu"><Input name="role_label" maxLength={200} defaultValue={dossier.role_label ?? ""} /></Field>
    <Field label="Cachet et conditions de rémunération"><Input name="cachet_info" maxLength={400} defaultValue={dossier.cachet_info ?? ""} /></Field>
  </div></ActionForm>;
}
// Une case par document : cochée = demandé à tous les enfants de moins de 16 ans du projet.
export function MinorPiecesCases({ project, pieces }: { project: string; pieces: { label: string; coche: boolean }[] }) {
  const [etat, setEtat] = useState(() => new Map(pieces.map(p => [p.label, p.coche])));
  const [erreur, setErreur] = useState<string | null>(null);
  const [, start] = useTransition();
  const basculer = (label: string, on: boolean) => {
    setEtat(prev => new Map(prev).set(label, on)); setErreur(null);
    start(async () => { const res = await toggleMinorRequirement(project, label, on); if (res.error) { setEtat(prev => new Map(prev).set(label, !on)); setErreur(res.error); } });
  };
  return <div className="flex flex-col gap-2">
    <ul className="grid gap-2 sm:grid-cols-2">{pieces.map(p => { const coche = etat.get(p.label) ?? p.coche; return <li key={p.label}>
      <label className={`flex h-full cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold ${coche ? "border-border-strong bg-ink" : "border-border bg-ink/60 text-text-muted"}`}>
        <input type="checkbox" className="h-5 w-5 shrink-0" checked={coche} onChange={e => basculer(p.label, e.target.checked)} />
        <span className="min-w-0 flex-1 break-words">{p.label}{PRECISIONS_PIECES[p.label] && <span className="mt-0.5 block text-xs font-normal text-text-muted">{PRECISIONS_PIECES[p.label]}</span>}</span>
        <span className="shrink-0 text-xs font-medium text-text-muted">{coche ? "Demandé" : "Pas demandé"}</span>
      </label></li>; })}</ul>
    {erreur && <p role="alert" className="text-sm text-danger">{erreur}</p>}
  </div>;
}
export function MinorAutrePieceForm({ project }: { project: string }) {
  return <ActionForm action={addMinorRequirement.bind(null, project)} label="＋ Ajouter ce document" secondaire>
    <input type="hidden" name="required" value="on" />
    <Field label="Un autre document à demander"><Input name="label" required maxLength={200} placeholder="Ex. avis du médecin, attestation d’assurance…" /></Field>
  </ActionForm>;
}
