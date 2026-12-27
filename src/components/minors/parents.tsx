"use client";
import { useActionState, useRef, useState, useTransition, type DragEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { GuardianFields } from "./guardian-fields";
import { MinorActionButton } from "./dossier-forms";
import { allongerLienParents, creerEnfant, envoyerLienParents } from "@/lib/minors/parents-actions";
import { revokeMinorLinks, uploadMinorDocument } from "@/lib/minors/actions";
import { etatLien, type LienParents } from "@/lib/minors/lien-parents";
import { allongerLienProduction, couperLienProduction, creerLienProduction, deposerPieceProduction } from "@/lib/minors/production-actions";

// Suivi du lien de dépôt : envoyer / renvoyer aux parents, allonger, couper.
export function SuiviLienParents({ dossierId, lien, parents }: { dossierId: string; lien: LienParents; parents: string[] }) {
  const actif = !!lien && !lien.expire;
  return <div className="flex flex-col gap-3">
    <p className="text-sm font-semibold">{etatLien(lien)}</p>
    <div className="flex flex-wrap items-start gap-2">
      <MinorActionButton action={() => envoyerLienParents(dossierId)} confirmation={{ titre: actif ? "Renvoyer un nouveau lien aux parents ?" : "Envoyer le lien de dépôt aux parents ?", detail: <>Un mail part à {parents.length ? parents.join(" et ") : "chaque représentant"} avec le lien (valable 7 jours), la liste des documents et la fiche sur le numéro de sécurité sociale de l’enfant.{actif ? " L’ancien lien ne fonctionnera plus." : ""}</>, bouton: "Oui, envoyer le mail", reversible: true }}>{actif ? "✉️ Renvoyer un nouveau lien" : "✉️ Envoyer aux parents"}</MinorActionButton>
      {lien && <MinorActionButton action={() => allongerLienParents(dossierId)}>⏳ Allonger de 7 jours</MinorActionButton>}
      {actif && <MinorActionButton action={() => revokeMinorLinks(dossierId)} confirmation={{ titre: "Couper les liens de ce dossier ?", detail: "Les parents et la production ne pourront plus ouvrir leurs liens. Les documents déjà déposés restent dans le dossier.", bouton: "Oui, couper les liens", reversible: true }}>✂️ Couper les liens</MinorActionButton>}
    </div>
  </div>;
}

// « ＋ Créer un enfant » : pour un enfant qui n'est passé par aucune annonce.
export function CreerEnfant({ project }: { project: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [naissance, setNaissance] = useState("");
  const [state, action, pending] = useActionState(creerEnfant.bind(null, project), {} as { error?: string; success?: string; enfant?: string });
  // Envoi à la main : envoyé par « action », le formulaire serait vidé par React après la réponse, même sur une erreur.
  const [, envoyer] = useTransition();
  return <>
    <Button type="button" variant="secondary" className="self-start" onClick={() => setOuvert(true)}>＋ Créer un enfant qui n’est pas dans la base</Button>
    {ouvert && <Modale titre="Créer un enfant" sousTitre="Sa fiche, ses représentants légaux et son dossier, d’un seul coup." onClose={() => setOuvert(false)} large>
      {state.enfant ? <div className="flex flex-col gap-3"><p role="status" className="font-semibold">✓ {state.success}</p><ButtonLink className="self-start" href={`/projets/${project}/mineurs?enfant=${state.enfant}#dossier`}>Ouvrir son dossier</ButtonLink></div> : <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); envoyer(() => action(fd)); }} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Prénom" required><Input name="prenom" required maxLength={120} /></Field>
          <Field label="Nom de famille" required><Input name="nom" required maxLength={120} /></Field>
          <Field label="Date de naissance" required><Input type="date" name="date_naissance" required value={naissance} onChange={(e) => setNaissance(e.target.value)} /></Field>
          <Field label="Email de l’enfant (différent de ceux des parents)" required><Input type="email" name="email" required maxLength={254} /></Field>
          <Field label="Adresse de l’enfant"><Input name="adresse" maxLength={300} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Code postal"><Input name="code_postal" maxLength={10} /></Field><Field label="Ville"><Input name="ville" maxLength={120} /></Field></div>
        </div>
        {naissance ? <GuardianFields key={naissance} birth={naissance} /> : <p className="text-sm text-text-muted">Indique la date de naissance pour saisir les représentants légaux.</p>}
        {state.error && <p role="alert" className="text-sm font-semibold text-danger">⚠️ {state.error}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={pending}>{pending ? "Création…" : "Créer l’enfant et ouvrir son dossier"}</Button><Button type="button" variant="secondary" onClick={() => setOuvert(false)}>Annuler</Button></div>
      </form>}
    </Modale>}
  </>;
}

// Page des parents : une zone de dépôt par document (glisser le fichier ou le choisir).
export function DepotPiece({ token, cle, deja, dossierProduction }: { token: string; cle: string; deja: boolean; dossierProduction?: string }) {
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [survol, setSurvol] = useState(false);
  const [envoi, envoyer] = useTransition();
  const champ = useRef<HTMLInputElement>(null);
  const deposer = (fichier: File | undefined | null) => {
    if (!fichier) return;
    const fd = new FormData(); fd.set("source_key", cle); fd.set("file", fichier);
    setMessage(null);
    envoyer(async () => {
      try { const res = dossierProduction ? await deposerPieceProduction(token, dossierProduction, cle, fd) : await uploadMinorDocument(token, null, fd); setMessage({ texte: res.error ?? "Document bien reçu. Notre équipe va le vérifier.", erreur: !!res.error }); }
      catch { setMessage({ texte: "Le dépôt a été interrompu. Réessayez.", erreur: true }); }
      if (champ.current) champ.current.value = "";
    });
  };
  const lacher = (e: DragEvent) => { e.preventDefault(); setSurvol(false); deposer(e.dataTransfer.files?.[0]); };
  return <div className="flex flex-col gap-2">
    <label onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={lacher}
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm font-semibold ${survol ? "border-coral bg-coral/10" : "border-border-strong"}`}>
      <span>{envoi ? "Envoi en cours…" : deja ? "📎 Glissez un nouveau fichier ici pour remplacer, ou cliquez pour le choisir" : "📎 Glissez le fichier ici, ou cliquez pour le choisir"}</span>
      <span className="text-xs font-normal text-text-muted">PDF ou photo, 10 Mo maximum</span>
      <input ref={champ} type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={envoi} onChange={(e) => deposer(e.target.files?.[0])} />
    </label>
    {message && <p role={message.erreur ? "alert" : "status"} className="text-sm font-semibold">{message.erreur ? "⚠️ " : "✓ "}{message.texte}</p>}
  </div>;
}

// Lien production du projet : créer (l'adresse s'affiche une fois, à copier), allonger, couper.
export function LienProduction({ project, lien }: { project: string; lien: { expires_at: string; expire: boolean } | null }) {
  const [cree, setCree] = useState<{ url?: string; error?: string } | null>(null);
  const [copie, setCopie] = useState(false);
  const [envoi, envoyer] = useTransition();
  const actif = !!lien && !lien.expire;
  const fin = lien ? new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date(lien.expires_at)) : "";
  return <div className="flex flex-col gap-3">
    <p className="text-sm font-semibold">{!lien ? "🔗 Pas de lien production pour ce projet" : lien.expire ? `⌛ Lien production expiré depuis le ${fin}` : `🔗 Lien production en cours, valable jusqu’au ${fin}`}</p>
    {cree?.url && <div className="flex flex-col gap-2 rounded-xl border-2 border-border-strong p-3">
      <p className="text-sm font-semibold">Copie ce lien maintenant et envoie-le à la production : il ne sera plus affiché.</p>
      <p className="break-all text-sm">{cree.url}</p>
      <Button type="button" variant="secondary" taille="petit" className="self-start" onClick={async () => { await navigator.clipboard.writeText(cree.url!); setCopie(true); }}>{copie ? "✓ Lien copié" : "📋 Copier le lien"}</Button>
    </div>}
    {cree?.error && <p role="alert" className="text-sm font-semibold">⚠️ {cree.error}</p>}
    <div className="flex flex-wrap items-start gap-2">
      <Button type="button" variant="secondary" disabled={envoi} onClick={() => envoyer(async () => { setCopie(false); setCree(await creerLienProduction(project)); })}>{envoi ? "Création…" : actif ? "🔗 Créer un nouveau lien (coupe l’ancien)" : "🔗 Créer le lien production"}</Button>
      {lien && <MinorActionButton action={() => allongerLienProduction(project)}>⏳ Allonger de 7 jours</MinorActionButton>}
      {actif && <MinorActionButton action={() => couperLienProduction(project)} confirmation={{ titre: "Couper le lien production ?", detail: "La production ne pourra plus ouvrir le dossier des enfants. Les pièces restent dans les dossiers.", bouton: "Oui, couper le lien", reversible: true }}>✂️ Couper le lien</MinorActionButton>}
    </div>
  </div>;
}
