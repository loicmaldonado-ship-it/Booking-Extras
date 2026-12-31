"use client";

import { lancerVague } from "@/components/ui/effets";
import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { nomComplet, formatPrenom } from "@/lib/noms";
import { AIDE_NOM_AGENT, agentRecoitLeMail, prenomPourMail, sujetPourMail } from "@/lib/casting/nom-dans-mail";
import { useImperativeHandle, useState, useTransition, type Ref } from "react";
import { useRouter } from "next/navigation";
import { EnvoyerTextos } from "@/components/textos/envoyer-textos";
import { enregistrerDernierMessage, lireDernierMessage } from "@/lib/messages/derniers-actions";
import { Modale } from "@/components/ui/modale";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Select } from "@/components/ui/field";
import { BoutonEssai, LIEN_PERSONNEL } from "@/components/messages/bouton-essai";
import { substituteTokens, substituteTokensHtml } from "@/lib/bookings/convocation";
import {
  recordCastingMessage,
  recordCastingMessagesBulk,
  rouvrirEnvoiCasting,
  updateCastingEntriesStatutBulk,
} from "@/lib/casting/actions";
import { cn } from "@/lib/cn";
import { decisionReouverture } from "@/lib/casting/rouvrir-envoi";
import { noterConvocationPresentiel, placerPlusieursEnPresentiel } from "@/lib/casting-presentiel/actions";
import { jourCourt } from "@/lib/casting-presentiel/jour-court";
import { adresseVoletPresentiel } from "@/lib/casting-presentiel/volet";
import { defaultCastingInviteMessage, defaultCastingRelanceMessage, MARQUE_A_REMPLIR } from "@/lib/casting/message-template";
import { defaultPresentielConvocationMessage } from "@/lib/casting-presentiel/message-template";
import { formatDateLong } from "@/lib/format-date";
import { EnvoyerEnBooking } from "@/components/casting/envoyer-en-booking";
import { AutresRolesSelection } from "@/components/casting/autres-roles-selection";
import {
  CASTING_STATUTS,
  formatTournageClause,
  type CastingRole,
  type CastingEntry,
} from "@/lib/casting/types";
import type { BookingStatut } from "@/lib/bookings/types";
import { nomModele, type MessageTemplate } from "@/lib/templates/types";
import { BoutonApercuPdf } from "@/components/casting/apercu-pdf";
import { genererVcardsCasting } from "@/lib/casting/vcards-actions";
import type { PresentielJourneeAvecCreneaux, PresentielAssignment } from "@/lib/casting-presentiel/journees";

const DEFAULT_BODY = "Bonjour {prenom},\n\n";

// Fenêtre de message : selftape (lien de dépôt), message libre, ou convocation présentiel (10/12/2026). Chaque type
// garde SON dernier message envoyé.
export type ModeMessage = "selftape" | "libre" | "convocation";
// Poignée pour ouvrir la fenêtre de message depuis l'en-tête du rôle (« 📹 Demander une selftape à tous »…).
export type PoigneeActionsSelection = { ouvrirMessage: (mode: ModeMessage) => void };
const MEMOIRE_MODE: Record<ModeMessage, string> = { selftape: "casting-selftape", libre: "casting-libre", convocation: "casting-convocation" };

function jourCourtIso(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}


// Barre de sélection d'un rôle du casting et toutes ses fenêtres (16/12/2026) : sortie de CastingRoleSection pour
// servir aussi dans la vue globale (demande de Loïc : « les mêmes options que quand on est en principale »).
// Selftape (lien), message, convocation, statut, déplacer / ajouter, vCards, contacts Mac, → Booking, présentiel.
// Rien n'est affiché tant que personne n'est sélectionné ; les brouillons de message restent tant que la page est ouverte.
export function ActionsSelectionRole({
  projetId,
  projetNom,
  origin,
  signature,
  role,
  entries,
  selected,
  setSelected,
  templates,
  presentielJournees,
  presentielAssignments,
  poignee,
}: {
  projetId: string;
  projetNom: string;
  origin: string;
  signature: string;
  role: CastingRole;
  entries: CastingEntry[];
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
  templates: MessageTemplate[];
  presentielJournees: PresentielJourneeAvecCreneaux[];
  presentielAssignments: Map<string, PresentielAssignment>;
  poignee?: Ref<PoigneeActionsSelection>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Profils dont l'envoi est en cours (« Envoi… » sur leur bouton) ; « tous » pour le bouton Envoyer à tous.
  const [envoiIds, setEnvoiIds] = useState<Set<string>>(new Set());
  const [envoiTous, setEnvoiTous] = useState(false);
  const [messageOuvert, setMessageOuvert] = useState(false);
  const [bulkSubject, setBulkSubject] = useState(`Booking Extras — casting « ${role.nom} »`);
  const [bulkMessage, setBulkMessage] = useState(() => defaultCastingInviteMessage(role));
  const [sentBulk, setSentBulk] = useState<Set<string>>(new Set());
  // Deux messages distincts : « selftape » (avec le lien de dépôt, redemandable à volonté) et « libre » (proposition,
  // refus, infos…). Un envoi n'est marqué « Envoyé » que pour le texte exact envoyé : modifier le message réactive les envois.
  const [modeMessage, setModeMessage] = useState<ModeMessage>("selftape");
  const [sentAvec, setSentAvec] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [reouvertureMessage, setReouvertureMessage] = useState<string | null>(null);
  const [presentielJourneeId, setPresentielJourneeId] = useState("");
  const [presentielResult, setPresentielResult] = useState<string | null>(null);
  const [presentielError, setPresentielError] = useState<string | null>(null);
  const [bulkStatut, setBulkStatut] = useState<BookingStatut | "">("");
  const [bulkStatutError, setBulkStatutError] = useState<string | null>(null);
  // Fenêtre d'action ouverte depuis la barre flottante (le message a la sienne : messageOuvert).
  const [fenetre, setFenetre] = useState<"statut" | "roles" | "booking" | "presentiel" | null>(null);

  // « 📇 vCards » : cartes de contact des profils sélectionnés, téléchargées en un fichier .vcf.
  const [vcardsPending, startVcardsTransition] = useTransition();
  const [vcardsMessage, setVcardsMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  function telechargerVcards() {
    setVcardsMessage(null);
    const ids = entries.filter((e) => selected.has(e.id)).map((e) => e.id);
    startVcardsTransition(async () => {
      const res = await genererVcardsCasting(ids);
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

  // Profils sélectionnés dont le lien d'envoi répondrait « Déjà envoyé » (selftape déjà transmise).
  const aRouvrir = entries.filter((e) => selected.has(e.id) && decisionReouverture(e).action === "rouvrir");
  // Le message contient le lien de dépôt : les profils à rouvrir doivent l'être avant l'envoi (sinon « Déjà envoyé »).
  const lienDansMessage = modeMessage === "selftape" || bulkMessage.includes("{lien}");
  const envoiBloque = lienDansMessage && aRouvrir.length > 0;
  const texteEnvoi = `${bulkSubject}\n${bulkMessage}`;
  const estEnvoye = (id: string) => sentBulk.has(id) && sentAvec === texteEnvoi;
  const dejaConvoque = (e: CastingEntry) => modeMessage === "convocation" && !!presentielAssignments.get(e.figurant_id)?.convocationEnvoyeeLe;
  // Profils sélectionnés qui ont un jour de présentiel : le bouton « 📨 Convocation » n'apparaît que s'il y en a.
  const nbPlacesSelection = entries.filter((e) => selected.has(e.id) && presentielAssignments.has(e.figurant_id)).length;
  const aCompleter = bulkMessage.includes(MARQUE_A_REMPLIR) || bulkSubject.includes(MARQUE_A_REMPLIR);
  const memoireMessage = `${MEMOIRE_MODE[modeMessage]}:${role.id}`;
  // Profils au statut « Validé » : les seuls qu'on peut envoyer en booking.
  const valides = entries.filter((e) => e.statut === "valide");
  const idsValidesSelectionnes = valides.filter((e) => selected.has(e.id)).map((e) => e.id);

  function tokens(entry: CastingEntry, canal: "mail" | "texto" = "mail") {
    const assignment = presentielAssignments.get(entry.figurant_id);
    return {
      // Un agent reçoit le mail : « Prénom NOM », pour ne pas confondre deux talents au même prénom. Un texto part
      // au téléphone de la personne elle-même : le prénom suffit.
      prenom: canal === "mail" ? prenomPourMail(entry.figurants) : formatPrenom(entry.figurants?.prenom),
      projet: projetNom,
      role: role.nom,
      date: formatTournageClause(role.date_tournage, role.date_tournage_fin),
      deadline: role.date_limite_envoi ? formatDateLong(role.date_limite_envoi) : "",
      signature,
      lien: `${origin}/casting/upload/${entry.request_token}`,
      lieu: assignment?.lieu ?? "Lieu à confirmer",
      horaire: assignment ? `${assignment.dateLabel}${assignment.heureLabel ? ` de ${assignment.heureLabel}` : " — créneau à définir"}` : "Créneau à définir",
    };
  }

  function applyTemplate(t?: MessageTemplate) {
    setBulkSubject(t ? t.sujet : `Casting « ${role.nom} »`);
    setBulkMessage(t ? t.corps : DEFAULT_BODY);
  }

  function applyInviteTemplate() {
    setBulkSubject(`Booking Extras — casting « ${role.nom} »`);
    setBulkMessage(defaultCastingInviteMessage(role));
  }

  function applyRelanceTemplate() {
    setBulkSubject(`Booking Extras — nouvelles indications pour « ${role.nom} »`);
    setBulkMessage(defaultCastingRelanceMessage(role));
  }

  function applyConvocationTemplate() {
    setBulkSubject(`Convocation casting — ${projetNom}`);
    setBulkMessage(defaultPresentielConvocationMessage());
  }

  function rouvrirEnvois() {
    const ids = aRouvrir.map((e) => e.id);
    if (ids.length === 0) return;
    setReouvertureMessage(null);
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof rouvrirEnvoiCasting>>;
      try {
        res = await rouvrirEnvoiCasting(ids);
      } catch {
        setReouvertureMessage("La connexion a été coupée : recharge la page pour voir qui a été rouvert.");
        return;
      }
      if (res.error) {
        setReouvertureMessage(res.error);
        return;
      }
      setReouvertureMessage(
        `${res.rouverts ?? 0} envoi${(res.rouverts ?? 0) > 1 ? "s" : ""} rouvert${(res.rouverts ?? 0) > 1 ? "s" : ""} : le lien déjà envoyé refonctionne.`
      );
      router.refresh();
    });
  }

  // On peut écrire à la personne : une adresse (la sienne ou celle de son agent) et une fiche de notre équipe.
  // Une convocation ne part qu'aux profils qui ont un jour de présentiel.
  function joignable(entry: CastingEntry) {
    return !entry.hors_equipe && !!(entry.figurants?.email || entry.figurants?.agent_email) && (modeMessage !== "convocation" || presentielAssignments.has(entry.figurant_id));
  }

  // Convocations parties : notées sur la place de chaque profil (« 📨 Convoqué·e le … »). Un message qui donne
  // l'horaire ({horaire}) est une convocation, par mail comme par texto, quel que soit le modèle choisi.
  const estConvocation = modeMessage === "convocation" || bulkMessage.includes("{horaire}") || bulkSubject.includes("{horaire}");
  async function noterConvocations(ids: string[]) {
    if (!estConvocation) return;
    const entryIds = ids.flatMap((id) => {
      const e = entries.find((x) => x.id === id);
      const place = e ? presentielAssignments.get(e.figurant_id) : null;
      return place ? [place.entryId] : [];
    });
    const res = await Promise.all(entryIds.map((id) => noterConvocationPresentiel(id)));
    const erreur = res.find((r) => r.error)?.error;
    if (erreur) setSendError(erreur);
    router.refresh();
  }

  function sendTo(entry: CastingEntry) {
    if (!joignable(entry) || !bulkMessage.trim()) return;
    const tk = tokens(entry);
    const texte = bulkMessage;
    const body = substituteTokens(texte, tk);
    const subj = sujetPourMail(substituteTokens(bulkSubject, tk), entry.figurants);
    const html = substituteTokensHtml(texte, tk, { bold: ["role", "projet"], italic: ["signature"] });
    setSendError(null);
    setEnvoiIds((prev) => new Set(prev).add(entry.id));
    startTransition(async () => {
      const result = await recordCastingMessage(entry.figurant_id, body, entry.figurants!.email, subj, projetId, {
        agentEmail: entry.figurants?.agent_email,
        rolePdfPath: role.pdf_storage_path,
        rolePdfFilename: role.pdf_filename,
        html,
      }).finally(() =>
        setEnvoiIds((prev) => {
          const next = new Set(prev);
          next.delete(entry.id);
          return next;
        })
      );
      // « Envoyé » seulement quand le serveur confirme : un échec laisse le bouton disponible pour réessayer.
      if (result?.error) setSendError(`Échec de l'envoi à ${nomComplet(entry.figurants)} : ${result.error}`);
      else {
        setSentBulk((prev) => new Set([...(sentAvec === texteEnvoi ? prev : []), entry.id]));
        setSentAvec(texteEnvoi);
        enregistrerDernierMessage(memoireMessage, bulkSubject, bulkMessage);
        await noterConvocations([entry.id]);
      }
    });
  }

  // Ouvre la fenêtre : « selftape » (lien de dépôt) ou « libre » (messages communs). Chaque type reprend SON dernier message
  // (sur tous les appareils) ; sans historique, la selftape part de l'invitation et le libre d'un message vierge.
  function ouvrirMessage(mode: ModeMessage = "libre") {
    setModeMessage(mode);
    setSentBulk(new Set());
    setSentAvec("");
    setReouvertureMessage(null);
    setSendError(null);
    if (mode === "selftape") applyInviteTemplate();
    else if (mode === "convocation") applyConvocationTemplate();
    else applyTemplate();
    setMessageOuvert(true);
    lireDernierMessage(`${MEMOIRE_MODE[mode]}:${role.id}`).then((dernier) => {
      if (!dernier) return;
      if (dernier.sujet) setBulkSubject(dernier.sujet);
      setBulkMessage(dernier.corps);
    });
  }

  function sendToAll() {
    // Une convocation ne repart pas d'elle-même à qui l'a déjà reçue (bouton « Renvoyer » sur sa ligne).
    const targets = entries.filter((e) => selected.has(e.id) && joignable(e) && !estEnvoye(e.id) && !dejaConvoque(e));
    if (targets.length === 0 || !bulkMessage.trim()) return;

    const payload = targets.map((entry) => {
      const tk = tokens(entry);
      const texte = bulkMessage;
      return {
        figurantId: entry.figurant_id,
        email: entry.figurants?.email ?? null,
        agentEmail: entry.figurants?.agent_email,
        subject: sujetPourMail(substituteTokens(bulkSubject, tk), entry.figurants),
        corps: substituteTokens(texte, tk),
        html: substituteTokensHtml(texte, tk, { bold: ["role", "projet"], italic: ["signature"] }),
      };
    });
    setSendError(null);
    setEnvoiTous(true);
    setEnvoiIds(new Set(targets.map((e) => e.id)));
    startTransition(async () => {
      let results: Awaited<ReturnType<typeof recordCastingMessagesBulk>>["results"];
      try {
        ({ results } = await recordCastingMessagesBulk(payload, projetId, {
          rolePdfPath: role.pdf_storage_path,
          rolePdfFilename: role.pdf_filename,
        }));
      } catch {
        // Connexion coupée ou page mise à jour pendant l'envoi : on ne sait pas qui a reçu. Rien n'est marqué « Envoyé »
        // à la place du serveur ; il faut vérifier avant de relancer pour ne pas écrire deux fois aux mêmes personnes.
        setSendError("La connexion a été coupée pendant l'envoi : certain·es ont peut-être déjà reçu le message. Recharge la page et regarde les messages de chaque profil avant de renvoyer.");
        return;
      } finally {
        setEnvoiTous(false);
        setEnvoiIds(new Set());
      }
      // Un profil n'est marqué « Envoyé » que si le serveur a confirmé son envoi. Les échecs sont nommés avec leur
      // raison et restent disponibles pour un nouvel essai (« Envoyer » à tous ne renvoie qu'à ceux qui restent).
      const echecs = results.filter((r) => r.error);
      const reussis = new Set(results.filter((r) => !r.error).map((r) => r.figurantId));
      setSentBulk((prev) => new Set([...(sentAvec === texteEnvoi ? prev : []), ...targets.filter((e) => reussis.has(e.figurant_id)).map((e) => e.id)]));
      setSentAvec(texteEnvoi);
      if (echecs.length > 0) {
        const detail = echecs
          .map((r) => `${nomComplet(targets.find((e) => e.figurant_id === r.figurantId)?.figurants)} (${r.error})`)
          .join(" ; ");
        setSendError(`${reussis.size} envoyé${reussis.size > 1 ? "s" : ""}, ${echecs.length} en échec : ${detail}`);
      }
      if (reussis.size > 0) {
        enregistrerDernierMessage(memoireMessage, bulkSubject, bulkMessage);
        await noterConvocations(targets.filter((e) => reussis.has(e.figurant_id)).map((e) => e.id));
      }
    });
  }

  const selectedJournee = presentielJournees.find((j) => j.id === presentielJourneeId);

  function placerSelection(creneauId: string | null) {
    if (!presentielJourneeId) return;
    setPresentielError(null);
    setPresentielResult(null);
    const figurantIds = entries.filter((e) => selected.has(e.id)).map((e) => e.figurant_id);
    startTransition(async () => {
      const r = await placerPlusieursEnPresentiel({ projetId, roleId: role.id, figurantIds, journeeId: presentielJourneeId, creneauId });
      if (r.error) {
        setPresentielError(r.error);
        return;
      }
      const morceaux = [
        r.places ? `${r.places} placé${r.places > 1 ? "s" : ""} sur un créneau` : null,
        r.sansHeure ? `${r.sansHeure} sur la journée, heure à fixer` : null,
      ].filter(Boolean);
      setPresentielResult(`✓ ${morceaux.join(", ") || "Rien à changer"}.`);
      if (r.erreurs && r.erreurs.length > 0) setPresentielError(r.erreurs.join(" "));
      router.refresh();
    });
  }

  function applyBulkStatut() {
    if (!bulkStatut) return;
    setBulkStatutError(null);
    const entryIds = entries.filter((e) => selected.has(e.id)).map((e) => e.id);
    startTransition(async () => {
      lancerVague();
      const result = await updateCastingEntriesStatutBulk(entryIds, bulkStatut);
      if (result?.error) setBulkStatutError(result.error);
      else {
        setSelected(new Set());
        setFenetre(null);
      }
    });
  }

  useImperativeHandle(poignee, () => ({ ouvrirMessage }));

  if (selected.size === 0) return null;
  return (
    <>
      {selected.size > 0 && (
        <>
          {/* Barre d'actions flottante : toujours visible en bas de l'écran tant que des profils sont sélectionnés. */}
          <div className="barre-montee pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-border-strong bg-ink px-3 py-2 shadow-lg">
              <span className="px-1 text-sm font-semibold">
                {selected.size} sélectionné{selected.size > 1 ? "·es" : "·e"}
              </span>
              <Button type="button" onClick={() => ouvrirMessage("selftape")}>
                📹 Selftape (lien)
              </Button>
              <Button type="button" variant="secondary" onClick={() => ouvrirMessage("libre")}>
                💬 Message
              </Button>
              {nbPlacesSelection > 0 && (
                <Button type="button" variant="secondary" onClick={() => ouvrirMessage("convocation")}>
                  📨 Convocation
                </Button>
              )}
              <Button type="button" variant="secondary" onClick={() => setFenetre("statut")}>
                Statut
              </Button>
              <Button type="button" variant="secondary" onClick={() => setFenetre("roles")}>
                ↪ Déplacer / Ajouter
              </Button>
              <Button type="button" variant="secondary" disabled={vcardsPending} onClick={telechargerVcards}>
                {vcardsPending ? "Préparation…" : "📇 vCards"}
              </Button>
              <AjouterContactsMac demande={() => ({ type: "casting", entryIds: entries.filter((e) => selected.has(e.id)).map((e) => e.id) })} />
              {valides.length > 0 && (
                <Button type="button" variant="secondary" onClick={() => setFenetre("booking")}>
                  → Booking
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setPresentielResult(null);
                  setPresentielError(null);
                  setFenetre("presentiel");
                }}
              >
                📅 Placer en présentiel
              </Button>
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
            <Select
              value={bulkStatut}
              onChange={(e) => setBulkStatut(e.target.value as BookingStatut)}
              className="w-44 text-xs"
            >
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
          {fenetre === "roles" && (
            <Modale
              titre="↪ Déplacer / Ajouter dans un autre rôle"
              sousTitre={`${selected.size} profil${selected.size > 1 ? "s" : ""} de « ${role.nom} »`}
              onClose={() => setFenetre(null)}
            >
              <AutresRolesSelection
                projetId={projetId}
                roleActuelId={role.id}
                entryIds={entries.filter((e) => selected.has(e.id)).map((e) => e.id)}
                onTermine={() => {
                  setFenetre(null);
                  setSelected(new Set());
                }}
              />
            </Modale>
          )}
          {fenetre === "booking" && (
            <Modale titre="→ Envoyer en booking" sousTitre={`${idsValidesSelectionnes.length} profil${idsValidesSelectionnes.length > 1 ? "s" : ""} validé${idsValidesSelectionnes.length > 1 ? "s" : ""} sur ${selected.size} sélectionné${selected.size > 1 ? "s" : ""}`} onClose={() => setFenetre(null)} large>
          <EnvoyerEnBooking
            roleId={role.id}
            roleNom={role.nom}
            categorie={role.categorie_cachet}
            dateDebut={role.date_tournage}
            dateFin={role.date_tournage_fin}
            idsValides={idsValidesSelectionnes}
            nbSelection={selected.size}
          />
            </Modale>
          )}
          {fenetre === "presentiel" && (
            <Modale
              titre="📅 Placer en présentiel"
              sousTitre={`${selected.size} profil${selected.size > 1 ? "s" : ""} — ils passent en Présentiel`}
              onClose={() => setFenetre(null)}
              bloquee={pending}
            >
              {presentielJournees.length === 0 ? (
                <p className="text-sm">
                  Aucune journée de présentiel sur ce projet.{" "}
                  <Button
                    type="button"
                    variant="secondary"
                    taille="petit"
                    onClick={() => {
                      setFenetre(null);
                      router.push(adresseVoletPresentiel(), { scroll: false });
                    }}
                  >
                    Créer des journées et des créneaux
                  </Button>
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-2">
                    {presentielJournees.map((j) => {
                      const libres = j.creneaux.reduce((n, c) => n + Math.max(0, c.capacite - c.occupants.length), 0);
                      const actif = presentielJourneeId === j.id;
                      return (
                        <button
                          key={j.id}
                          type="button"
                          aria-pressed={actif}
                          onClick={() => {
                            setPresentielJourneeId(j.id);
                            setPresentielResult(null);
                            setPresentielError(null);
                          }}
                          className={cn(
                            "flex flex-col items-center rounded-xl border-2 px-4 py-2 text-sm font-semibold transition-colors",
                            actif ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
                          )}
                        >
                          📅 {jourCourt(j.date)}
                          <span className="text-[11px] font-medium">
                            {libres} place{libres > 1 ? "s" : ""} libre{libres > 1 ? "s" : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {selectedJournee && (
                    <>
                      <p className="text-xs text-text-muted">Choisis le créneau (ils y vont tous) :</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedJournee.creneaux.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            disabled={pending}
                            title={c.occupants.length > 0 ? `Déjà là : ${c.occupants.join(", ")}` : "Personne pour l'instant"}
                            onClick={() => placerSelection(c.id)}
                            className="flex flex-col items-center rounded-xl border-2 border-border-strong px-3 py-1.5 text-sm font-semibold hover:border-text disabled:opacity-60"
                          >
                            {c.heure_debut.slice(0, 5).replace(":", "h")} – {c.heure_fin.slice(0, 5).replace(":", "h")}
                            <span className="text-[11px] font-medium">
                              {c.occupants.length}/{c.capacite}
                            </span>
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => placerSelection(null)}
                          className="rounded-xl border-2 border-dashed border-border-strong px-3 py-1.5 text-sm font-medium hover:border-text disabled:opacity-60"
                        >
                          Ce jour, heure à fixer
                        </button>
                      </div>
                    </>
                  )}
                  {presentielResult && (
                    <p role="status" className="text-sm font-semibold">
                      {presentielResult}
                    </p>
                  )}
                  {presentielError && (
                    <p role="alert" className="text-sm text-danger">
                      {presentielError}
                    </p>
                  )}
                </div>
              )}
            </Modale>
          )}
          {messageOuvert && (
            <Modale
              titre={modeMessage === "selftape" ? "📹 Demander une selftape (avec le lien)" : modeMessage === "convocation" ? "📨 Convocation au casting présentiel" : "💬 Message"}
              sousTitre={
                modeMessage === "convocation"
                  ? `${nbPlacesSelection} profil${nbPlacesSelection > 1 ? "s" : ""} avec un jour de présentiel sur ${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""} — jour, heure et lieu remplis pour chacun·e`
                  : `Pour ${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""}`
              }
              onClose={() => setMessageOuvert(false)}
              large
            >
            <div className="flex flex-col gap-3">
              {lienDansMessage && aRouvrir.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border-2 border-yellow bg-ink px-3 py-2">
                  <p className="text-sm font-semibold">
                    {aRouvrir.length} profil{aRouvrir.length > 1 ? "s ont" : " a"} déjà envoyé leur selftape : à rouvrir avant d&apos;envoyer le lien
                  </p>
                  <p className="text-xs text-text-muted">
                    Sinon leur lien affichera « Déjà envoyé ». Rouvrir fait refonctionner le même lien ; leurs fichiers déjà reçus restent visibles
                    jusqu&apos;à ce qu&apos;ils en renvoient, et « À traiter » / « Complet » repassent en « Incomplet ». Les envois sont bloqués tant
                    que ce n&apos;est pas fait.
                  </p>
                  <p className="text-xs text-text-muted">{aRouvrir.map((e) => nomComplet(e.figurants)).join(", ")}</p>
                  <div>
                    <Button type="button" variant="secondary" disabled={pending} onClick={rouvrirEnvois}>
                      Rouvrir l&apos;envoi pour {aRouvrir.length} profil{aRouvrir.length > 1 ? "s" : ""}
                    </Button>
                  </div>
                </div>
              )}
              {envoiBloque && <p className="text-sm font-medium text-danger">Rouvre d&apos;abord l&apos;envoi des profils ci-dessus avant d&apos;envoyer le lien.</p>}
              {aCompleter && <p className="text-sm font-medium text-danger">Remplace le passage « {MARQUE_A_REMPLIR} » par tes indications avant d&apos;envoyer.</p>}
              {reouvertureMessage && <p role="status" className="text-sm text-text">{reouvertureMessage}</p>}
              {sendError && <p className="text-sm text-danger">{sendError}</p>}
              {(() => {
                const horsEquipe = entries.filter((e) => selected.has(e.id) && e.hors_equipe);
                if (horsEquipe.length === 0) return null;
                return (
                  <p role="note" className="rounded-lg border border-border-strong px-3 py-2 text-sm text-text">
                    <strong>⚠️ {horsEquipe.map((e) => nomComplet(e.figurants)).join(", ")}</strong>{" "}
                    {horsEquipe.length > 1 ? "sont des comédien·nes" : "est un·e comédien·ne"} d&apos;une autre équipe : ton
                    compte ne peut pas {horsEquipe.length > 1 ? "leur" : "lui"} écrire. Demande à un·e administrateur·rice de
                    te rattacher à cette équipe (Admin → <em>Rattacher à mon équipe</em>), puis recharge la page.
                    {horsEquipe.length < selected.size ? " Les autres profils reçoivent le message normalement." : ""}
                  </p>
                );
              })()}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-text-muted">Modèle :</span>
                {modeMessage === "selftape" ? (
                  <>
                    <button
                      type="button"
                      onClick={applyInviteTemplate}
                      className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                    >
                      Invitation (avec le lien)
                    </button>
                    <button
                      type="button"
                      onClick={applyRelanceTemplate}
                      className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                    >
                      Relance avec nouvelles indications
                    </button>
                  </>
                ) : modeMessage === "convocation" ? (
                  <button
                    type="button"
                    onClick={applyConvocationTemplate}
                    className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                  >
                    Convocation présentiel
                  </button>
                ) : (
                  nbPlacesSelection > 0 && (
                    <button
                      type="button"
                      onClick={() => ouvrirMessage("convocation")}
                      className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                    >
                      📨 Passer en convocation présentiel
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => applyTemplate()}
                  className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:text-text"
                >
                  Vierge
                </button>
                {templates.length > 0 && (
                  // Liste déroulante plutôt qu'une pastille par modèle : une vingtaine de modèles poussaient le message hors de l'écran.
                  <Select
                    value=""
                    onChange={(e) => {
                      const t = templates.find((x) => x.id === e.target.value);
                      if (t) applyTemplate(t);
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
              <Input value={bulkSubject} onChange={(e) => setBulkSubject(e.target.value)} placeholder="Sujet" />
              {entries.some((e) => selected.has(e.id) && !e.hors_equipe && agentRecoitLeMail(e.figurants)) && (
                <p className="text-xs text-text-muted">{AIDE_NOM_AGENT}</p>
              )}
              <textarea
                data-lettre
                value={bulkMessage}
                data-requis
                onChange={(e) => setBulkMessage(e.target.value)}
                rows={8}
                className="w-full rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
              />
              {role.pdf_filename && (
                <p className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                  📎 {role.pdf_filename} sera joint automatiquement.
                  <BoutonApercuPdf source={{ url: `/casting/roles/${role.id}/pdf` }} titre={role.pdf_filename} />
                </p>
              )}
              <div className="flex flex-col gap-2">
                {entries
                  .filter((e) => selected.has(e.id))
                  .map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>
                        {nomComplet(e.figurants)}
                        {e.hors_equipe ? (
                          <span className="ml-2 text-xs font-medium text-text">— autre équipe : envoi impossible</span>
                        ) : !e.figurants?.email && !e.figurants?.agent_email && (
                          <span className="ml-2 text-xs text-text-muted">Pas d&apos;email</span>
                        )}
                        {!e.hors_equipe && e.figurants?.agent_email && (
                          <span className="ml-2 text-xs text-text-muted">
                            {e.figurants?.email ? "— agent en copie" : "— envoyé à l'agent (pas de contact direct)"}
                          </span>
                        )}
                        {modeMessage === "convocation" && !presentielAssignments.has(e.figurant_id) && (
                          <span className="ml-2 text-xs font-medium text-text">— pas de jour de présentiel : place-le·la d&apos;abord (📅 sur sa carte)</span>
                        )}
                        {dejaConvoque(e) && (
                          <span className="ml-2 text-xs font-medium text-text">
                            — déjà convoqué·e le {jourCourtIso(presentielAssignments.get(e.figurant_id)!.convocationEnvoyeeLe!)}
                          </span>
                        )}
                        {presentielAssignments.get(e.figurant_id) && (
                          <span className="ml-2 text-xs text-text-muted">
                            — {presentielAssignments.get(e.figurant_id)!.dateLabel}
                            {presentielAssignments.get(e.figurant_id)!.heureLabel
                              ? ` ${presentielAssignments.get(e.figurant_id)!.heureLabel}`
                              : ""}
                          </span>
                        )}
                      </span>
                      <Button
                        type="button"
                        variant={estEnvoye(e.id) ? "ghost" : "secondary"}
                        disabled={!joignable(e) || !bulkMessage.trim() || envoiBloque || aCompleter}
                        onClick={() => sendTo(e)}
                      >
                        <LibelleEnvoi etat={estEnvoye(e.id) ? "envoye" : envoiIds.has(e.id) ? "envoi" : "pret"}>
                          {dejaConvoque(e) ? "Renvoyer" : "Envoyer"} à {formatPrenom(e.figurants?.prenom)}
                        </LibelleEnvoi>
                      </Button>
                    </div>
                  ))}
              </div>
              {(() => {
                const premier = entries.find((e) => selected.has(e.id) && joignable(e));
                return (
                  <BoutonEssai
                    projetId={projetId}
                    pour={premier ? nomComplet(premier.figurants) : null}
                    disabled={!bulkMessage.trim() || aCompleter}
                    roleId={role.id}
                    message={() => {
                      if (!premier) return null;
                      const tk = { ...tokens(premier), lien: LIEN_PERSONNEL };
                      return {
                        sujet: sujetPourMail(substituteTokens(bulkSubject, tk), premier.figurants),
                        corps: substituteTokens(bulkMessage, tk),
                        html: substituteTokensHtml(bulkMessage, tk, { bold: ["role", "projet"], italic: ["signature"] }),
                      };
                    }}
                  />
                );
              })()}
              <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="ghost" onClick={() => setMessageOuvert(false)}>
                  Fermer
                </Button>
                <EnvoyerTextos
                  libelle={`📱 En textos (${selected.size})`}
                  disabled={!bulkMessage.trim() || envoiBloque || aCompleter}
                  onEnvoye={(cles) => {
                    enregistrerDernierMessage(memoireMessage, bulkSubject, bulkMessage);
                    noterConvocations(cles);
                  }}
                  destinataires={entries
                    .filter((e) => selected.has(e.id) && e.figurants && !e.hors_equipe && (modeMessage !== "convocation" || presentielAssignments.has(e.figurant_id)))
                    .map((e) => ({
                      nom: nomComplet(e.figurants),
                      telephone: e.figurants!.telephone,
                      texte: substituteTokens(bulkMessage, tokens(e, "texto")),
                      cle: e.id,
                      figurantId: e.figurant_id,
                      projetId,
                    }))}
                />
                <Button
                  type="button"
                  disabled={!bulkMessage.trim() || envoiBloque || aCompleter || !entries.some((e) => selected.has(e.id) && joignable(e) && !dejaConvoque(e))}
                  onClick={sendToAll}
                >
                  <LibelleEnvoi etat={envoiTous ? "envoi" : "pret"}>
                    {modeMessage === "convocation" ? "Convoquer tous ceux qui ne l'ont pas été" : "Envoyer à tous"}
                  </LibelleEnvoi>
                </Button>
              </div>
            </div>
            </Modale>
          )}
        </>
      )}
    </>
  );
}
