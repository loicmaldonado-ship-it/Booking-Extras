"use client";

import { lancerVagueCoches } from "@/components/ui/effets";
import { useConfirmation } from "@/components/ui/confirmation";
import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { nomComplet, formatPrenom } from "@/lib/noms";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "@/components/ui/image";
import { MenuStatut } from "@/components/ui/menu-statut";
import { Select, Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";
import { BarreProgression } from "@/components/ui/barre-progression";
import { Button } from "@/components/ui/button";
import { ContactIcons } from "@/components/ui/contact-icons";
import { PreviewButton, type PreviewItem } from "@/components/figurants/figurant-preview-modal";
import { substituteTokens, substituteTokensHtml } from "@/lib/bookings/convocation";
import type { BookingStatut } from "@/lib/bookings/types";
import {
  removePresentielEntry,
  updatePresentielStatut,
  updatePresentielStatutBulk,
  updatePresentielEntryRole,
  updatePresentielEntryNotes,
  noterConvocationPresentiel,
  marquerConvocationPresentiel,
  marquerReponsePresentiel,
} from "@/lib/casting-presentiel/actions";
import { EntryNotesField } from "@/components/casting/entry-notes-field";
import { EnvoyerEnBooking } from "@/components/casting/envoyer-en-booking";
import { recordCastingMessage } from "@/lib/casting/actions";
import { envoyerPresentielEnBooking } from "@/lib/casting/booking-actions";
import { genererVcardsCasting } from "@/lib/casting/vcards-actions";
import { lireDernierMessage, enregistrerDernierMessage } from "@/lib/messages/derniers-actions";
import { joignableParMail, mentionMail } from "@/lib/casting-presentiel/destinataires-agent";
import { AIDE_NOM_AGENT, agentRecoitLeMail, prenomPourMail, sujetPourMail } from "@/lib/casting/nom-dans-mail";
import { avecLienBienRecu, defaultPresentielConvocationMessage } from "@/lib/casting-presentiel/message-template";
import { CASTING_STATUTS, castingStatutLabel, castingStatutTone, type CategorieCachet } from "@/lib/casting/types";
import { nomModele, type MessageTemplate } from "@/lib/templates/types";
import type { PresentielEntry } from "@/lib/casting-presentiel/types";
import type { Creneau } from "@/components/essayages/creneaux-panel";

type RoleOption = {
  id: string;
  nom: string;
  // Texte du rôle (PDF chargé dans « ⚙️ Calibrer »), joint aux messages de la personne.
  pdf_storage_path?: string | null;
  pdf_filename?: string | null;
  categorie_cachet?: CategorieCachet | null;
  date_tournage?: string | null;
  date_tournage_fin?: string | null;
};

type ModeMessage = "convocation" | "libre";

const MESSAGE_LIBRE = "Bonjour {prenom},\n\n\n\n{signature}";

function heureLabel(h: string) {
  return h.slice(0, 5);
}

function jourCourt(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}

export function PresentielJourneeTable({
  rows,
  roles = [],
  creneaux = [],
  lieu,
  dateLabel,
  projetId,
  projetNom,
  signature,
  journeeId,
  templates = [],
  publicOrigin = "",
}: {
  rows: PresentielEntry[];
  roles?: RoleOption[];
  creneaux?: Creneau[];
  lieu?: string | null;
  dateLabel?: string;
  projetId?: string;
  projetNom?: string;
  signature?: string;
  journeeId?: string;
  templates?: MessageTemplate[];
  publicOrigin?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Lignes dont l'envoi est en cours (« Envoi… » sur leur bouton, puis « ✓ Envoyé » une fois confirmé par le serveur).
  const [enCours, setEnCours] = useState<Set<string>>(new Set());
  // « Envoyer à tous » : nombre de mails du lot, pour la barre de progression.
  const [lot, setLot] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fenetre, setFenetre] = useState<"message" | "statut" | "booking" | null>(null);
  const [modeMessage, setModeMessage] = useState<ModeMessage>("convocation");
  const [subject, setSubject] = useState(`Convocation casting — ${projetNom ?? ""}`);
  const [message, setMessage] = useState(defaultPresentielConvocationMessage());
  const [avecBienRecu, setAvecBienRecu] = useState(true);
  const [avecTexteRole, setAvecTexteRole] = useState(true);
  const pdfDuRole = (r: PresentielEntry) => (r.role_id ? roles.find((x) => x.id === r.role_id)?.pdf_storage_path ?? null : null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [sendError, setSendError] = useState<string | null>(null);
  const [bulkStatut, setBulkStatut] = useState<BookingStatut | "">("");
  const [bulkStatutError, setBulkStatutError] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [vcardsMessage, setVcardsMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [vcardsPending, startVcards] = useTransition();

  const previewItems: PreviewItem[] = rows.map((r) => ({
    id: r.figurant_id,
    prenom: formatPrenom(r.figurants?.prenom),
    nom: r.figurants?.nom ?? "",
    ville: null,
    portraitUrl: r.portraitUrl,
  }));

  const selection = rows.filter((r) => selected.has(r.id));
  const valides = rows.filter((r) => r.statut === "valide");
  const memoire = `presentiel-${modeMessage}:${journeeId ?? ""}`;

  const { confirmer, fenetre: fenetreSuppression } = useConfirmation();

  async function remove(id: string) {
    if (!(await confirmer({ titre: "Retirer ce profil de la journée de présentiel ?", bouton: "Oui, retirer", efface: `efface-${id}` }))) return;
    startTransition(async () => {
      const result = await removePresentielEntry(id);
      setRoleError(result.error ?? null);
      if (!result.error) router.refresh();
    });
  }

  function changeStatut(id: string, statut: BookingStatut) {
    startTransition(async () => {
      const result = await updatePresentielStatut(id, statut);
      setRoleError(result.error ?? null);
      if (!result.error) router.refresh();
    });
  }

  function basculerConvocation(r: PresentielEntry) {
    startTransition(async () => {
      const result = await marquerConvocationPresentiel(r.id, !r.convocation_envoyee_le);
      setRoleError(result.error ?? null);
      if (!result.error) router.refresh();
    });
  }

  function basculerReponse(r: PresentielEntry) {
    startTransition(async () => {
      const result = await marquerReponsePresentiel(r.id, !r.reponse_recue_le);
      setRoleError(result.error ?? null);
      if (!result.error) router.refresh();
    });
  }

  function applyBulkStatut() {
    if (!bulkStatut) return;
    setBulkStatutError(null);
    const entryIds = selection.map((r) => r.id);
    startTransition(async () => {
      const result = await updatePresentielStatutBulk(entryIds, bulkStatut);
      if (result?.error) setBulkStatutError(result.error);
      else {
        setFenetre(null);
        router.refresh();
      }
    });
  }

  function changeRole(id: string, roleId: string) {
    startTransition(async () => {
      const result = await updatePresentielEntryRole(id, roleId || null);
      setRoleError(result.error ?? null);
      if (!result.error) router.refresh();
    });
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function horaireFor(r: PresentielEntry) {
    const c = creneaux.find((c) => c.id === r.creneau_id);
    if (!c) return `${dateLabel ?? ""} — créneau à définir`.trim();
    return `${dateLabel ? `${dateLabel} de ` : ""}${heureLabel(c.heure_debut)} à ${heureLabel(c.heure_fin)}`;
  }

  function tokensFor(r: PresentielEntry) {
    return {
      // Un agent reçoit le mail : « Prénom NOM », pour ne pas confondre deux talents au même prénom.
      prenom: prenomPourMail(r.figurants),
      projet: projetNom ?? "",
      role: r.casting_roles?.nom ?? "",
      lieu: lieu ?? "Lieu à confirmer",
      horaire: horaireFor(r),
      signature: signature ?? "",
    };
  }

  function ouvrirMessage(mode: ModeMessage) {
    setModeMessage(mode);
    setSent(new Set());
    setSendError(null);
    if (mode === "convocation") {
      setSubject(`Convocation casting — ${projetNom ?? ""}`);
      setMessage(defaultPresentielConvocationMessage());
    } else {
      setSubject(`Casting — ${projetNom ?? ""}`);
      setMessage(MESSAGE_LIBRE);
    }
    setFenetre("message");
    // Reprend le dernier message envoyé depuis cette journée (sur tous les appareils).
    lireDernierMessage(`presentiel-${mode}:${journeeId ?? ""}`).then((dernier) => {
      if (!dernier) return;
      if (dernier.sujet) setSubject(dernier.sujet);
      setMessage(dernier.corps);
    });
  }

  function appliquerModele(t?: MessageTemplate) {
    setSubject(t ? t.sujet : `Casting — ${projetNom ?? ""}`);
    setMessage(t ? t.corps : MESSAGE_LIBRE);
  }

  function texteFor(r: PresentielEntry) {
    const lien = modeMessage === "convocation" && avecBienRecu && r.reponse_token ? `${publicOrigin}/recu/presentiel/${r.reponse_token}` : null;
    return lien ? avecLienBienRecu(message, lien) : message;
  }

  function sendTo(r: PresentielEntry) {
    if (!joignableParMail(r.figurants) || !message.trim()) return;
    const tk = tokensFor(r);
    const texte = texteFor(r);
    const body = substituteTokens(texte, tk);
    const subj = sujetPourMail(substituteTokens(subject, tk), r.figurants);
    const html = substituteTokensHtml(texte, tk, { bold: ["role", "projet"], italic: ["signature"] });
    // Un message qui donne l'horaire est une convocation, quel que soit le modèle choisi.
    const convocation = modeMessage === "convocation" || message.includes("{horaire}");
    setSendError(null);
    setEnCours((prev) => new Set(prev).add(r.id));
    startTransition(async () => {
      const result = await recordCastingMessage(r.figurant_id, body, r.figurants?.email ?? null, subj, projetId, {
        html,
        agentEmail: r.figurants?.agent_email ?? null,
        rolePdfPath: avecTexteRole ? pdfDuRole(r) : null,
      }).finally(() =>
        setEnCours((prev) => {
          const next = new Set(prev);
          next.delete(r.id);
          return next;
        })
      );
      if (result?.error) {
        setSendError(`Échec de l'envoi à ${formatPrenom(r.figurants?.prenom)} : ${result.error}`);
        setSent((prev) => {
          const next = new Set(prev);
          next.delete(r.id);
          return next;
        });
        return;
      }
      setSent((prev) => new Set([...prev, r.id]));
      enregistrerDernierMessage(memoire, subject, message);
      if (convocation) await noterConvocationPresentiel(r.id);
      router.refresh();
    });
  }

  // « Envoyer à tous » : la convocation ne repart pas d'elle-même à qui l'a déjà reçue (bouton « Renvoyer » sur sa ligne).
  const aEnvoyer = selection.filter(
    (r) => joignableParMail(r.figurants) && !sent.has(r.id) && !enCours.has(r.id) && !(modeMessage === "convocation" && r.convocation_envoyee_le)
  );

  function sendToAll() {
    setLot(aEnvoyer.length);
    for (const r of aEnvoyer) sendTo(r);
  }

  function telechargerVcards() {
    setVcardsMessage(null);
    const ids = selection.map((r) => r.id);
    startVcards(async () => {
      const res = await genererVcardsCasting(ids, "presentiel");
      if (res.error || !res.contenu || !res.nom) {
        setVcardsMessage({ texte: res.error ?? "Export impossible, réessaie.", erreur: true });
        return;
      }
      const lien = document.createElement("a");
      const url = URL.createObjectURL(new Blob([res.contenu], { type: "text/vcard;charset=utf-8" }));
      lien.href = url;
      lien.download = res.nom;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      URL.revokeObjectURL(url);
      const n = res.nbCartes ?? 0;
      const sans = res.nbSansContact ?? 0;
      setVcardsMessage({
        texte: `${n} vCard${n > 1 ? "s" : ""} téléchargée${n > 1 ? "s" : ""}${sans > 0 ? ` · ${sans} sans téléphone ni email, ignoré${sans > 1 ? "s" : ""}` : ""}`,
        erreur: false,
      });
    });
  }

  // → Booking : silhouettes et doublures seulement (un rôle ne va jamais en booking), par rôle (fonction, cachet et
  // dates du rôle), seulement les profils « Validé » sur la journée.
  const rolesBookables = roles.filter((role) => role.categorie_cachet === "silhouette" || role.categorie_cachet === "doublure");
  const parRole = rolesBookables
    .map((role) => {
      const duRole = selection.filter((r) => r.role_id === role.id);
      return { role, duRole, idsValides: duRole.filter((r) => r.statut === "valide").map((r) => r.id) };
    })
    .filter((g) => g.duRole.length > 0);
  const horsBooking = selection.filter((r) => !rolesBookables.some((role) => role.id === r.role_id)).length;

  return (
    <div className="flex flex-col gap-4">
      {fenetreSuppression}
      {roleError && <p role="alert" className="text-sm text-danger">{roleError}</p>}
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              lancerVagueCoches();
              setSelected(selected.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)));
            }}
          >
            {selected.size === rows.length ? "Tout désélectionner" : "✅ Tout sélectionner"}
          </Button>
          {valides.length > 0 && (
            <Button type="button" variant="secondary" onClick={() => setSelected(new Set(valides.map((r) => r.id)))}>
              Sélectionner les validés ({valides.length})
            </Button>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {rows.map((r, i) => (
          <div
            key={r.id}
            id={`efface-${r.id}`}
            data-envol={r.id}
            className="carte-survol relative flex flex-col items-center gap-2 rounded-xl border border-border bg-ink-raised p-3 text-center"
          >
            <input
              type="checkbox"
              aria-label={`Sélectionner ${r.figurants ? nomComplet(r.figurants) : "ce profil"}`}
              checked={selected.has(r.id)}
              onChange={() => toggleSelect(r.id)}
              className="absolute left-2 top-2 z-10 h-4 w-4 rounded border-border accent-coral"
            />
            <button
              type="button"
              onClick={() => remove(r.id)}
              aria-label={`Retirer ${r.figurants ? nomComplet(r.figurants) : "ce profil"} de la journée`}
              disabled={pending}
              className="absolute right-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-ink/80 text-xs text-text hover:bg-danger hover:text-ink"
              title="Retirer de cette journée"
            >
              ×
            </button>
            <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-ink-raised-2">
              {r.portraitUrl && <Image src={r.portraitUrl} alt="" fill className="object-cover" />}
              {r.statut === "valide" && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-turquoise text-xs text-ink"
                  title="Validé"
                >
                  ✓
                </span>
              )}
            </div>
            <div className="text-sm font-medium">
              {r.figurants ? nomComplet(r.figurants) : "—"}
            </div>
            {(r.origineCasting || r.misAuPresentiel) && (
              <div className="flex w-full flex-col gap-0.5 text-left text-xs text-text-muted">
                {r.origineCasting && <p>{r.origineCasting}</p>}
                {r.misAuPresentiel && <p>{r.misAuPresentiel}</p>}
              </div>
            )}
            {roles.length > 0 ? (
              <Select
                aria-label={`Rôle : ${r.figurants ? nomComplet(r.figurants) : "profil"}`}
                value={r.role_id ?? ""}
                onChange={(e) => changeRole(r.id, e.target.value)}
                disabled={pending}
                className="w-full text-xs"
              >
                <option value="">Rôle (aucun)</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.nom}
                  </option>
                ))}
              </Select>
            ) : (
              r.casting_roles && <div className="text-[10px] text-coral">{r.casting_roles.nom}</div>
            )}
            <MenuStatut
              label={`Statut du casting de ${r.figurants ? nomComplet(r.figurants) : "ce profil"}`}
              value={r.statut as BookingStatut}
              options={CASTING_STATUTS as { value: BookingStatut; label: string; tone: string }[]}
              tone={castingStatutTone(r.statut)}
              disabled={pending}
              onChange={(statut) => changeStatut(r.id, statut)}
            />
            {/* Suivi : statut dans son rôle au Casting, convocation envoyée, réponse. */}
            <div className="flex w-full flex-col gap-1 text-left text-xs">
              {r.role_id && (
                <p className="text-text-muted">
                  Casting : <strong className="text-text">{r.statutCasting ? castingStatutLabel(r.statutCasting as BookingStatut) : "pas dans le rôle"}</strong>
                </p>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => basculerConvocation(r)}
                title={r.convocation_envoyee_le ? "Décocher la convocation" : "Cocher si la convocation est partie autrement (texto, téléphone, agent…)"}
                className={
                  r.convocation_envoyee_le
                    ? "self-start rounded-full border-2 border-text bg-text px-2 py-0.5 font-semibold text-ink disabled:opacity-50"
                    : "self-start rounded-full border-2 border-border-strong px-2 py-0.5 font-semibold hover:border-coral disabled:opacity-50"
                }
              >
                {r.convocation_envoyee_le ? `✓ 📨 Convoqué·e le ${jourCourt(r.convocation_envoyee_le)}` : "📨 Pas convoqué·e : cocher Convoqué·e"}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => basculerReponse(r)}
                title={r.reponse_recue_le ? "Décocher la réponse" : "Cocher quand la personne (ou son agent) a répondu"}
                className={
                  r.reponse_recue_le
                    ? "self-start rounded-full border-2 border-turquoise bg-turquoise px-2 py-0.5 font-semibold text-ink disabled:opacity-50"
                    : "self-start rounded-full border-2 border-border-strong px-2 py-0.5 font-semibold hover:border-coral disabled:opacity-50"
                }
              >
                {r.reponse_recue_le ? `✓ Répondu le ${jourCourt(r.reponse_recue_le)}` : "Pas de réponse : cocher Répondu"}
              </button>
            </div>
            <div className="flex items-center gap-1">
              {!r.figurants?.telephone && !r.figurants?.email && (r.figurants?.agent_telephone || r.figurants?.agent_email) ? (
                <>
                  <span className="text-xs text-text-muted">🎭 Agent</span>
                  <ContactIcons telephone={r.figurants?.agent_telephone} email={r.figurants?.agent_email} />
                </>
              ) : (
                <ContactIcons telephone={r.figurants?.telephone} email={r.figurants?.email} />
              )}
              <PreviewButton items={previewItems} index={i} envol={r.id} />
            </div>
            <EntryNotesField initialValue={r.notes} onSave={(notes) => updatePresentielEntryNotes(r.id, notes)} />
          </div>
        ))}
        {rows.length === 0 && (
          <p className="col-span-full py-10 text-center text-text-muted">Aucun profil pour cette journée.</p>
        )}
      </div>

      {selected.size > 0 && (
        <>
          {/* Barre d'actions flottante, comme au Casting : toujours visible tant que des profils sont sélectionnés. */}
          <div className="barre-montee pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-border-strong bg-ink px-3 py-2 shadow-lg">
              <span className="px-1 text-sm font-semibold">
                {selected.size} sélectionné{selected.size > 1 ? "·es" : "·e"}
              </span>
              <Button type="button" onClick={() => ouvrirMessage("convocation")}>
                📨 Convocation
              </Button>
              <Button type="button" variant="secondary" onClick={() => ouvrirMessage("libre")}>
                💬 Message
              </Button>
              <Button type="button" variant="secondary" onClick={() => setFenetre("statut")}>
                Statut
              </Button>
              <Button type="button" variant="secondary" disabled={vcardsPending} onClick={telechargerVcards}>
                {vcardsPending ? "Préparation…" : "📇 vCards"}
              </Button>
              <AjouterContactsMac demande={() => ({ type: "presentiel", entryIds: selection.map((r) => r.id) })} />
              {parRole.length > 0 && (
                <Button type="button" variant="secondary" onClick={() => setFenetre("booking")}>
                  → Booking
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSelected(new Set());
                  setFenetre(null);
                  setVcardsMessage(null);
                }}
              >
                Annuler
              </Button>
              {vcardsMessage && (
                <p role={vcardsMessage.erreur ? "alert" : "status"} className={`w-full px-1 text-center text-xs ${vcardsMessage.erreur ? "text-danger" : "text-text-muted"}`}>
                  {vcardsMessage.texte}
                </p>
              )}
            </div>
          </div>

          {fenetre === "statut" && (
            <Modale titre="Changer le statut" sousTitre={`Pour ${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""}`} onClose={() => setFenetre(null)}>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-ink px-3 py-2">
                <span className="text-xs font-medium text-text-muted">Statut :</span>
                <Select value={bulkStatut} onChange={(e) => setBulkStatut(e.target.value as BookingStatut)} className="w-44 text-xs">
                  <option value="">Choisir...</option>
                  {CASTING_STATUTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
                <Button type="button" variant="secondary" disabled={pending || !bulkStatut} onClick={applyBulkStatut}>
                  Appliquer à {selected.size} sélectionné{selected.size > 1 ? "s" : ""}
                </Button>
                {bulkStatutError && <span className="text-xs text-danger">{bulkStatutError}</span>}
              </div>
            </Modale>
          )}

          {fenetre === "booking" && (
            <Modale titre="→ Envoyer en booking" sousTitre="Silhouettes et doublures : seuls les profils « Validé » sur la journée partent" onClose={() => setFenetre(null)} large>
              <div className="flex flex-col gap-3">
                {parRole.map(({ role, duRole, idsValides }) => (
                  <div key={role.id} className="flex flex-col gap-1">
                    <p className="text-sm font-semibold">{role.nom}</p>
                    <EnvoyerEnBooking
                      roleId={role.id}
                      roleNom={role.nom}
                      categorie={role.categorie_cachet ?? "role"}
                      dateDebut={role.date_tournage ?? null}
                      dateFin={role.date_tournage_fin ?? null}
                      idsValides={idsValides}
                      nbSelection={duRole.length}
                      envoyerAvec={envoyerPresentielEnBooking}
                    />
                  </div>
                ))}
                {horsBooking > 0 && (
                  <p className="text-xs text-text-muted">
                    {horsBooking} profil{horsBooking > 1 ? "s" : ""} hors silhouette ou doublure (ou sans rôle) : pas de booking.
                  </p>
                )}
              </div>
            </Modale>
          )}

          {fenetre === "message" && (
            <Modale
              titre={modeMessage === "convocation" ? "📨 Convocation au casting" : "💬 Message"}
              sousTitre={`Pour ${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""}`}
              onClose={() => setFenetre(null)}
            >
              <div className="flex flex-col gap-3">
                {sendError && <p role="alert" className="text-sm text-danger">{sendError}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubject(`Convocation casting — ${projetNom ?? ""}`);
                      setMessage(defaultPresentielConvocationMessage());
                    }}
                    className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                  >
                    Convocation présentiel
                  </button>
                  <button
                    type="button"
                    onClick={() => appliquerModele()}
                    className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text"
                  >
                    Vierge
                  </button>
                  {templates.length > 0 && (
                    <Select
                      value=""
                      onChange={(e) => {
                        const t = templates.find((x) => x.id === e.target.value);
                        if (t) appliquerModele(t);
                      }}
                      className="w-60 text-xs"
                      aria-label="Autres modèles"
                    >
                      <option value="">Autres modèles…</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {nomModele(t)}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>
                <p className="text-xs text-text-muted">
                  {"{lieu}"} et {"{horaire}"} sont remplis automatiquement par profil (lieu de la journée, créneau
                  assigné).
                </p>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Sujet" />
                {selection.some((r) => agentRecoitLeMail(r.figurants)) && <p className="text-xs text-text-muted">{AIDE_NOM_AGENT}</p>}
                <textarea
                  data-lettre
                  value={message}
                  data-requis
                  onChange={(e) => setMessage(e.target.value)}
                  rows={8}
                  className="w-full rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
                />
                {selection.some((r) => pdfDuRole(r)) && (
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={avecTexteRole} onChange={(e) => setAvecTexteRole(e.target.checked)} className="accent-coral" />
                    📎 Joindre le texte du rôle (PDF de « ⚙️ Calibrer ») : chaque personne reçoit celui de son rôle
                  </label>
                )}
                {modeMessage === "convocation" && (
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={avecBienRecu} onChange={(e) => setAvecBienRecu(e.target.checked)} className="accent-coral" />
                    Ajouter le lien « 👍 Bien reçu » (un clic suffit, la carte passe en « Répondu »)
                  </label>
                )}
                <div className="flex flex-col gap-2">
                  {selection.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>
                        {nomComplet(r.figurants)}
                        {mentionMail(r.figurants) && <span className="ml-2 text-xs text-text-muted">{mentionMail(r.figurants)}</span>}
                        {avecTexteRole && pdfDuRole(r) && <span className="ml-2 text-xs text-text-muted">· 📎 texte du rôle</span>}
                        {modeMessage === "convocation" && r.convocation_envoyee_le && !sent.has(r.id) && (
                          <span className="ml-2 text-xs text-text-muted">— déjà convoqué·e le {jourCourt(r.convocation_envoyee_le)}</span>
                        )}
                      </span>
                      <Button
                        type="button"
                        variant={sent.has(r.id) ? "ghost" : "secondary"}
                        disabled={!joignableParMail(r.figurants) || !message.trim() || sent.has(r.id) || enCours.has(r.id)}
                        onClick={() => {
                          setLot(0);
                          sendTo(r);
                        }}
                      >
                        <LibelleEnvoi etat={sent.has(r.id) ? "envoye" : enCours.has(r.id) ? "envoi" : "pret"}>
                          {modeMessage === "convocation" && r.convocation_envoyee_le
                            ? `Renvoyer à ${formatPrenom(r.figurants?.prenom)}`
                            : `Envoyer à ${formatPrenom(r.figurants?.prenom)}`}
                        </LibelleEnvoi>
                      </Button>
                    </div>
                  ))}
                </div>
                {lot > 1 && enCours.size > 0 && <BarreProgression fait={lot - enCours.size} total={lot} />}
                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                  <Button type="button" variant="ghost" onClick={() => setFenetre(null)}>
                    Fermer
                  </Button>
                  <Button type="button" disabled={!message.trim() || aEnvoyer.length === 0} onClick={sendToAll}>
                    <LibelleEnvoi etat={enCours.size > 0 ? "envoi" : "pret"}>Envoyer à tous ({aEnvoyer.length})</LibelleEnvoi>
                  </Button>
                </div>
              </div>
            </Modale>
          )}
        </>
      )}
    </div>
  );
}
