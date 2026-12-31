"use client";

import { SelectMenu } from "@/components/ui/menu-choix";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useBasculeGlissante } from "@/components/ui/use-bascule";
import { useRetourAvion } from "@/components/ui/use-retour-avion";
import { lancerAvions, lancerLettre, lancerRangement, lancerVagueCoches } from "@/components/ui/effets";
import { useRouter } from "next/navigation";
import Image from "@/components/ui/image";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { ContactIcons } from "@/components/ui/contact-icons";
import { rowTokens, type Row, type MessageRow } from "@/components/bookings/bookings-table";
import { BoutonEssai, LIEN_PERSONNEL } from "@/components/messages/bouton-essai";
import { substituteTokens } from "@/lib/bookings/convocation";
import { STATUTS, statutTone, type BookingStatut } from "@/lib/bookings/types";
import { bulkUpdateBookings, recordBookingMessage } from "@/lib/bookings/actions";
import { clearUnreviewedReplies, marquerReponseLueGmail } from "@/lib/bookings/inbox-actions";
import { BulleReponses, FenetreReponses } from "@/components/bookings/bulles-reponses";
import { grouperReponses, personneSuivante, texteSansCitation } from "@/lib/bookings/reponses";
import type { InboxReply } from "@/lib/email/inbox";
import { Modale } from "@/components/ui/modale";
import { useConfirmation } from "@/components/ui/confirmation";
import { ReleveTextos } from "@/components/textos/releve-textos";
import { releverMails } from "@/lib/releve-client";
import { mettreEnFileTextos } from "@/lib/textos/actions";
import { PiecesDuMessage } from "@/components/pieces/pieces-du-message";
import { prolongerPiecesEnvoi } from "@/lib/pieces/actions";
import { texteAvecLiens, type PieceJointe } from "@/lib/pieces/types";
import { NOM_RACCOURCI } from "@/components/textos/envoyer-textos";
import { FIGURANT_MESSAGE_CATEGORIES } from "@/lib/candidats/types";
import { nomModele, type MessageTemplate } from "@/lib/templates/types";
import { formatPrenom, nomComplet, trierParNom } from "@/lib/noms";
import { telephoneInternational } from "@/lib/textos/telephone";
import { formatDateLong, formatDateTime } from "@/lib/format-date";
import { cn } from "@/lib/cn";
import {
  creerEnvoi,
  envoyerEnvoiEmail,
  marquerEnvoiTextos,
  marquerRecu,
  supprimerEnvoi,
} from "@/lib/messages/envois-actions";
import type { EnvoiDestinataire, EnvoiJournee } from "@/lib/messages/envois";
import { rangerHistorique } from "@/lib/messages/historique";
import { variablesVides } from "@/lib/messages/apercu";

// Les À REBOOKER restent dans l'onglet : après un changement de date, ce sont justement eux qu'il faut prévenir.
const EXCLUS = new Set(["annulé", "indisponible"]);
const PAQUET = 10;

type Canal = "email" | "texto";
type Etat = "recu" | "repondu" | "attente" | "echec" | "non_envoye";
type EtatComplet = { etat: Etat; reponse: MessageRow | null };
type TextoPret = { cle: string; nom: string; telephone: string | null; texte: string };

const ETATS: Record<Etat, { label: string; classe: string }> = {
  recu: { label: "✓ Bien reçu", classe: "bg-turquoise/15 text-turquoise" },
  repondu: { label: "💬 A répondu", classe: "bg-coral/15 text-coral" },
  attente: { label: "⏳ Sans nouvelles", classe: "bg-yellow/15 text-yellow" },
  echec: { label: "⚠ Échec", classe: "bg-danger/15 text-danger" },
  non_envoye: { label: "Pas envoyé", classe: "bg-ink-raised-2 text-text" },
};

// Fond de carte selon le statut (même code couleur que Bookings) ; jaune
// fluo dès que la convocation a reçu son BIEN REÇU.
const CARTE_STATUT: Record<string, string> = {
  default: "border-border-strong bg-ink-raised",
  coral: "border-coral/60 bg-coral/10",
  turquoise: "border-turquoise/50 bg-turquoise/10",
  confirme: "border-turquoise bg-turquoise/25",
  yellow: "border-yellow/50 bg-yellow/10",
  danger: "border-danger/50 bg-danger/10",
  indispo: "border-danger bg-danger/25",
};
const SELECT_STATUT: Record<string, string> = {
  default: "bg-ink-raised-2 text-text",
  coral: "bg-coral/15 text-coral",
  turquoise: "bg-turquoise/15 text-turquoise",
  confirme: "bg-turquoise text-white",
  yellow: "bg-yellow/15 text-yellow",
  danger: "bg-danger/15 text-danger",
  indispo: "bg-danger text-white",
};
const BLEU_TEXTO = "bg-[#2563eb] text-white";

function lienRecu(origin: string, token: string) {
  return `${origin}/recu/${token}`;
}

function texteFinal(corps: string, r: Row, journeeLieu: string | null, avecAccuse: boolean, lien: string) {
  const texte = substituteTokens(corps, rowTokens(r, journeeLieu));
  return avecAccuse ? `${texte}\n\n👍 Merci de confirmer la bonne réception en un clic : ${lien}` : texte;
}

function categorieLabel(c: string) {
  return FIGURANT_MESSAGE_CATEGORIES.find((x) => x.value === c)?.label ?? c;
}

// Textos personnalisés via le relais Mac (file d'attente).
async function textosDepuisMac(liste: TextoPret[]) {
  return mettreEnFileTextos(liste);
}

// Raccourci iPhone : la liste est copiée au moment du clic (Safari exige
// un geste direct pour le presse-papiers), puis le raccourci est lancé.
function textosDepuisIphone(liste: TextoPret[]) {
  const messages = liste
    .map((d) => ({ tel: telephoneInternational(d.telephone), texte: d.texte }))
    .filter((d): d is { tel: string; texte: string } => !!d.tel);
  return navigator.clipboard.writeText(JSON.stringify({ messages })).then(() => {
    window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(NOM_RACCOURCI)}`;
    return messages.length;
  });
}

// Réponse arrivée par mail : une fois traitée dans l'appli, on peut la
// passer en « lu » dans la boîte Gmail du projet.
function BoutonLuGmail({ m }: { m: MessageRow }) {
  const router = useRouter();
  const [pending, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  if (!m.mail_message_id || m.mail_message_id.startsWith("sms:") || m.sender !== "figurant") return null;
  if (m.lu_gmail_le) return <span className="text-[11px] font-medium text-turquoise">✓ Lu dans Gmail</span>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={(e) => {
          e.stopPropagation();
          setErreur(null);
          demarrer(async () => {
            const res = await marquerReponseLueGmail(m.id);
            if (res.error) setErreur(res.error);
            else router.refresh();
          });
        }}
        className="rounded-full border-2 border-coral bg-ink px-2 py-0.5 text-[11px] font-semibold text-coral disabled:opacity-50"
      >
        {pending ? "…" : "✓ Marquer comme lu dans Gmail"}
      </button>
      {erreur && <span className="text-[11px] text-danger">{erreur}</span>}
    </span>
  );
}

// Onglet Messages d'une journée : les profils à gauche (trombi ou liste,
// statut modifiable), un panneau fixe à droite avec deux sections séparées
// Mail et Texto (écrire + suivi), et la fiche messages de chaque profil.
// Confirmations et résultats dans le panneau, jamais en bandeau flottant.
export function MessagesJournee({
  rows,
  envois,
  projetId,
  date,
  templates,
  journeeLieu,
  publicOrigin,
  piecesModeles,
  messagesByFigurant,
  reponsesATraiter = [],
}: {
  // Réponses pas encore traitées des personnes de la journée : une bulle au-dessus de leur carte (comme dans Bookings).
  reponsesATraiter?: InboxReply[];
  rows: Row[];
  envois: EnvoiJournee[];
  projetId: string;
  date: string;
  templates: MessageTemplate[];
  journeeLieu: string | null;
  publicOrigin: string;
  piecesModeles: Record<string, PieceJointe[]>;
  messagesByFigurant: Record<string, MessageRow[]>;
}) {
  const router = useRouter();
  const actifs = useMemo(
    () => trierParNom(rows.filter((r) => r.figurants && !EXCLUS.has(r.statut)), (r) => r.figurants),
    [rows]
  );
  const rowParFigurant = useMemo(() => new Map(rows.map((r) => [r.figurant_id ?? "", r])), [rows]);
  const [cochés, setCochés] = useState<Set<string>>(new Set());
  // Réponse arrivée pendant que la page est affichée : un avion revient se poser sur la carte.
  useRetourAvion(rows);
  const [filtre, setFiltre] = useState("tous");
  const [vue, setVue] = useState<"trombi" | "liste">(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem("messages-vue") === "liste" ? "liste" : "trombi";
    } catch {
      return "trombi";
    }
  });
  const [canal, setCanal] = useState<Canal>("email");
  // Fenêtre « Écrire » : fermée, elle garde ce qui a été tapé.
  const [ecrire, setEcrire] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);
  const [panneauMobile, setPanneauMobile] = useState(false);
  const [pending, demarrer] = useTransition();
  const [erreurLigne, setErreurLigne] = useState<string | null>(null);
  // Bulles : réponses marquées traitées ici (retirées tout de suite, sans attendre la relecture de la page).
  const [traitees, setTraitees] = useState<Set<string>>(new Set());
  const [reponsesDe, setReponsesDe] = useState<string | null>(null);
  const [erreurReponse, setErreurReponse] = useState<string | null>(null);
  const reponsesParFigurant = useMemo(
    () => grouperReponses(reponsesATraiter.filter((x) => !traitees.has(x.messageId))),
    [reponsesATraiter, traitees]
  );

  function ouvrirReponses(apres: string | null, restantes: Set<string> = new Set(reponsesParFigurant.keys())) {
    setErreurReponse(null);
    const ordre = actifs.map((r) => r.figurant_id).filter((id): id is string => !!id);
    setReponsesDe(personneSuivante(ordre, restantes, apres));
  }

  // « ✓ Traité » : la bulle disparaît, la fenêtre passe à la personne suivante.
  function marquerTraite(figurantId: string) {
    const ids = (reponsesParFigurant.get(figurantId) ?? []).map((x) => x.messageId);
    const restantes = new Set(reponsesParFigurant.keys());
    restantes.delete(figurantId);
    setTraitees((t) => new Set([...t, ...ids]));
    ouvrirReponses(figurantId, restantes);
    demarrer(async () => {
      const res = await clearUnreviewedReplies(ids);
      if (res?.error) {
        setTraitees((t) => new Set([...t].filter((id) => !ids.includes(id))));
        setReponsesDe(figurantId);
        setErreurReponse(res.error);
      }
    });
  }

  function changerVue(v: "trombi" | "liste") {
    setVue(v);
    try {
      localStorage.setItem("messages-vue", v);
    } catch {}
  }

  function maj(id: string, changes: Parameters<typeof bulkUpdateBookings>[1]) {
    setErreurLigne(null);
    demarrer(async () => {
      const res = await bulkUpdateBookings([id], changes);
      if (res.error) setErreurLigne(res.error);
      router.refresh();
    });
  }

  function etatDe(d: EnvoiDestinataire): EtatComplet {
    const reponse = d.envoye_le
      ? ((messagesByFigurant[d.figurant_id] ?? [])
          .filter((m) => m.sender === "figurant" && m.created_at > d.envoye_le!)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))[0] ?? null)
      : null;
    if (reponse) return { etat: "repondu", reponse };
    if (d.accuse_le) return { etat: "recu", reponse: null };
    if (!d.envoye_le) return { etat: d.erreur ? "echec" : "non_envoye", reponse: null };
    return { etat: "attente", reponse: null };
  }

  const envoisParFigurant = useMemo(() => {
    const m = new Map<string, { envoi: EnvoiJournee; d: EnvoiDestinataire }[]>();
    for (const e of [...envois].reverse()) {
      for (const d of e.destinataires) {
        const l = m.get(d.figurant_id) ?? [];
        l.push({ envoi: e, d });
        m.set(d.figurant_id, l);
      }
    }
    return m;
  }, [envois]);

  function ouvrirFiche(bookingId: string) {
    setFiche(bookingId);
    setPanneauMobile(true);
  }

  const propositionRepondu = actifs.filter((r) => r.reponse_booking).length;
  const convocationEnvoyee = actifs.filter((r) => r.convocation_envoyee).length;
  const convocationRepondu = actifs.filter((r) => r.reponse_recue).length;
  const ficheRow = fiche ? (rows.find((r) => r.id === fiche) ?? null) : null;

  const panneauProps: PanneauProps = {
    actifs,
    cochés,
    onCochés: setCochés,
    canal,
    onCanal: setCanal,
    onEcrire: (c) => {
      setCanal(c);
      setEcrire(true);
      // Téléphone / iPad debout : le panneau plein écran se referme, sinon la fenêtre d'écriture s'ouvrait derrière lui.
      setPanneauMobile(false);
    },
    envois,
    etatDe,
    rowParFigurant,
    ficheRow,
    onFiche: setFiche,
    onFermer: () => {
      setPanneauMobile(false);
      setFiche(null);
    },
    maj,
    pending,
    erreurLigne,
    envoisParFigurant,
    messagesByFigurant,
    projetId,
    date,
    templates,
    journeeLieu,
    publicOrigin,
    piecesModeles,
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded-full border border-border bg-ink px-3 py-1">
          Proposition : <strong>{propositionRepondu}</strong>/{actifs.length} ont répondu
        </span>
        <span className="rounded-full border border-border bg-ink px-3 py-1">
          Convocation : <strong>{convocationEnvoyee}</strong>/{actifs.length} envoyées · <strong>{convocationRepondu}</strong> BIEN REÇU
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
        {/* Une bulle par message envoyé : ce qu'il a donné (réponses, sans nouvelles, bien reçu) ; un clic ouvre le détail. */}
        {envois.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text">Messages envoyés pour cette journée</span>
            <div className="flex flex-wrap items-start gap-2">
              {envois.map((e) => (
                <SuiviEnvoi key={e.id} {...panneauProps} onFiche={(id) => (id ? ouvrirFiche(id) : setFiche(null))} envoi={e} />
              ))}
            </div>
          </div>
        )}
        <ProfilsJournee
          actifs={actifs}
          cochés={cochés}
          onCochés={setCochés}
          filtre={filtre}
          onFiltre={setFiltre}
          vue={vue}
          onVue={changerVue}
          envoisParFigurant={envoisParFigurant}
          etatDe={etatDe}
          onStatut={(id, statut) => maj(id, { statut })}
          onFiche={ouvrirFiche}
          pending={pending}
          reponsesParFigurant={reponsesParFigurant}
          onReponses={(figurantId) => {
            setErreurReponse(null);
            setReponsesDe(figurantId);
          }}
          onRevue={() => ouvrirReponses(null)}
        />
        </div>
        {/* Grand écran : panneau fixé à droite. */}
        <div className="hidden lg:sticky lg:top-4 lg:block">
          <Panneau {...panneauProps} />
        </div>
      </div>

      {(() => {
        const r = reponsesDe ? (rows.find((x) => x.figurant_id === reponsesDe) ?? null) : null;
        const reponses = reponsesDe ? reponsesParFigurant.get(reponsesDe) : undefined;
        if (!r || !reponses || !reponsesDe) return null;
        return (
          <FenetreReponses
            key={reponsesDe}
            nom={nomComplet(r.figurants)}
            detail={[r.fonction, r.cachet, r.heure_convocation?.slice(0, 5)].filter(Boolean).join(" · ") || "Fonction et heure à préciser"}
            photo={
              r.portraitUrl ? (
                <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-raised-2">
                  <Image src={r.portraitUrl} alt="" fill sizes="64px" className="object-cover" />
                </span>
              ) : undefined
            }
            reponses={reponses}
            statut={r.statut}
            onStatut={(statut) => maj(r.id, { statut })}
            reponseBooking={!!r.reponse_booking}
            onReponseBooking={(v) => maj(r.id, { reponse_booking: v })}
            convocationEnvoyee={r.convocation_envoyee}
            reponseRecue={r.reponse_recue}
            onReponseRecue={(v) => maj(r.id, { reponse_recue: v })}
            pending={pending}
            autresPersonnes={reponsesParFigurant.size - 1}
            onTraite={() => marquerTraite(reponsesDe)}
            onSuivante={() => ouvrirReponses(reponsesDe)}
            onRepondre={async (texte) => {
              const dernier = reponses[reponses.length - 1];
              const sujet = dernier?.sujet ? (/^re\s*:/i.test(dernier.sujet) ? dernier.sujet : `Re: ${dernier.sujet}`) : `Re : ${r.projets?.nom ?? "tournage"}`;
              // Arrivée par mail : la réponse part dans la même conversation (le serveur reprend l'objet du mail).
              const mailRecu = [...reponses].reverse().find((x) => x.parMail);
              const res = await recordBookingMessage(reponsesDe, texte, r.figurants?.email ?? null, sujet, projetId, r.id, undefined, mailRecu?.messageId ?? null);
              return res?.error ?? null;
            }}
            erreur={erreurReponse ?? erreurLigne}
            onClose={() => setReponsesDe(null)}
          />
        );
      })()}

      <Ecrire {...panneauProps} choisis={actifs.filter((r) => cochés.has(r.id))} ouverte={ecrire} onFermer={() => setEcrire(false)} />

      {/* iPad debout / téléphone : le panneau glisse depuis la droite. */}
      {panneauMobile && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-ink p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
          <Panneau {...panneauProps} />
        </div>
      )}
      {!panneauMobile && (
        <button
          type="button"
          onClick={() => setPanneauMobile(true)}
          className="fixed bottom-5 right-5 z-30 rounded-full bg-coral px-5 py-3 font-semibold text-ink shadow-lg lg:hidden"
        >
          ✉️ Envois{cochés.size > 0 ? ` · ${cochés.size}` : ""}
        </button>
      )}
    </div>
  );
}

function ProfilsJournee({
  actifs,
  cochés,
  onCochés,
  filtre,
  onFiltre,
  vue,
  onVue,
  envoisParFigurant,
  etatDe,
  onStatut,
  onFiche,
  pending,
  reponsesParFigurant,
  onReponses,
  onRevue,
}: {
  reponsesParFigurant: Map<string, InboxReply[]>;
  onReponses: (figurantId: string) => void;
  onRevue: () => void;
  actifs: Row[];
  cochés: Set<string>;
  onCochés: (s: Set<string>) => void;
  filtre: string;
  onFiltre: (f: string) => void;
  vue: "trombi" | "liste";
  onVue: (v: "trombi" | "liste") => void;
  envoisParFigurant: Map<string, { envoi: EnvoiJournee; d: EnvoiDestinataire }[]>;
  etatDe: (d: EnvoiDestinataire) => EtatComplet;
  onStatut: (id: string, statut: BookingStatut) => void;
  onFiche: (bookingId: string) => void;
  pending: boolean;
}) {
  const envoisDe = (r: Row) => envoisParFigurant.get(r.figurant_id ?? "") ?? [];
  const aRepondu = (r: Row) => envoisDe(r).some((x) => etatDe(x.d).etat === "repondu");
  const aTraiter = (r: Row) => !!r.figurant_id && reponsesParFigurant.has(r.figurant_id);
  const nbATraiter = actifs.filter(aTraiter).length;
  const bulleDe = (r: Row, enLigne = false) => {
    const reponses = r.figurant_id ? reponsesParFigurant.get(r.figurant_id) : undefined;
    if (!reponses) return null;
    return <BulleReponses nom={nomComplet(r.figurants)} reponses={reponses} enLigne={enLigne} onOuvrir={() => onReponses(r.figurant_id!)} />;
  };
  const affiches = actifs.filter((r) => {
    if (filtre === "a_traiter") return aTraiter(r);
    if (filtre === "sans_reponse_booking") return !r.reponse_booking;
    if (filtre === "sans_bien_recu") return r.convocation_envoyee && !r.reponse_recue;
    if (filtre === "attente") return envoisDe(r).some((x) => etatDe(x.d).etat === "attente");
    if (filtre === "reponses") return aRepondu(r);
    return true;
  });
  const tousCoches = affiches.length > 0 && affiches.every((r) => cochés.has(r.id));

  function basculer(id: string) {
    const next = new Set(cochés);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onCochés(next);
  }

  function selectStatut(r: Row) {
    const tone = statutTone(r.statut);
    return (
      <SelectMenu
        value={r.statut}
        disabled={pending}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onStatut(r.id, e.target.value as BookingStatut)}
        aria-label={`Statut de ${nomComplet(r.figurants)}`}
        className={cn(
          "w-full cursor-pointer rounded-full border-0 px-3 py-1.5 text-center text-xs font-semibold outline-none disabled:opacity-60",
          SELECT_STATUT[tone] ?? SELECT_STATUT.default
        )}
      >
        {STATUTS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </SelectMenu>
    );
  }

  function pastilles(r: Row) {
    return (
      <div className="flex flex-wrap justify-center gap-1">
        <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-medium", r.reponse_booking ? ETATS.recu.classe : ETATS.attente.classe)}>
          Proposition {r.reponse_booking ? "✓" : "⏳"}
        </span>
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
            !r.convocation_envoyee ? ETATS.non_envoye.classe : r.reponse_recue ? ETATS.recu.classe : ETATS.attente.classe
          )}
        >
          Convoc {!r.convocation_envoyee ? "–" : r.reponse_recue ? "✓" : "⏳"}
        </span>
        {envoisDe(r).map(({ envoi, d }) => {
          const { etat } = etatDe(d);
          return (
            <span
              key={envoi.id}
              title={`${envoi.titre} — ${ETATS[etat].label}`}
              className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-medium", ETATS[etat].classe)}
            >
              {envoi.canal === "texto" ? "📱" : "✉️"} {envoi.titre.length > 12 ? `${envoi.titre.slice(0, 11)}…` : envoi.titre}{" "}
              {etat === "recu" ? "✓" : etat === "repondu" ? "💬" : etat === "attente" ? "⏳" : etat === "echec" ? "⚠" : "–"}
            </span>
          );
        })}
      </div>
    );
  }

  // La réponse à lire est dans la bulle au-dessus de la carte ; ce bouton ouvre tout l'historique de la personne.
  function boutonFiche(r: Row) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onFiche(r.id);
        }}
        className="w-full rounded-full border-2 border-border-strong bg-ink px-2 py-1 text-xs font-semibold text-text hover:border-coral"
      >
        Ouvrir ses messages
      </button>
    );
  }

  const filtres = [
    { cle: "tous", label: `Tous (${actifs.length})` },
    { cle: "a_traiter", label: `💬 À traiter (${nbATraiter})` },
    { cle: "sans_reponse_booking", label: "Proposition sans réponse" },
    { cle: "sans_bien_recu", label: "Convocation sans BIEN REÇU" },
    { cle: "attente", label: "⏳ Sans nouvelles d'un message" },
    { cle: "reponses", label: "💬 Ont répondu" },
  ];

  return (
    <Card className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {filtres.map((f) => (
            <button
              key={f.cle}
              type="button"
              onClick={() => onFiltre(f.cle)}
              className={cn(
                "rounded-full border px-2.5 py-1 font-medium",
                filtre === f.cle ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-coral"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              lancerVagueCoches();
              const next = new Set(cochés);
              for (const r of affiches) {
                if (tousCoches) next.delete(r.id);
                else next.add(r.id);
              }
              onCochés(next);
            }}
            className="rounded-full border border-border-strong bg-ink px-2.5 py-1 font-medium text-text hover:border-coral"
          >
            {tousCoches ? "Tout décocher" : "Tout cocher"}
          </button>
          <div className="flex overflow-hidden rounded-full border border-border-strong">
            {(["trombi", "liste"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  if (v !== vue) lancerRangement();
                  onVue(v);
                }}
                className={cn("px-3 py-1 font-medium", vue === v ? "bg-coral text-ink" : "bg-ink text-text hover:text-coral")}
              >
                {v === "trombi" ? "🖼️ Trombi" : "☰ Liste"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {nbATraiter > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-strong bg-ink-raised px-3 py-2">
          <span className="text-sm font-semibold">
            💬 {nbATraiter} personne{nbATraiter > 1 ? "s ont" : " a"} répondu : sa réponse est en bulle au-dessus de sa carte.
          </span>
          <Button type="button" taille="petit" onClick={onRevue}>
            Les passer en revue
          </Button>
        </div>
      )}
      {affiches.length === 0 ? (
        <p className="text-sm text-text-muted">Personne dans ce filtre.</p>
      ) : vue === "trombi" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {affiches.map((r) => {
            const coche = cochés.has(r.id);
            const bulle = bulleDe(r);
            return (
              <div key={r.id} className={cn("flex flex-col", bulle && "gap-2.5")}>
              {bulle}
              <div
                role="button"
                tabIndex={0}
                aria-pressed={coche}
                data-envol={r.figurant_id}
                onClick={() => basculer(r.id)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === " " || e.key === "Enter") {
                    e.preventDefault();
                    basculer(r.id);
                  }
                }}
                className={cn(
                  "relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 p-2 text-center",
                  r.reponse_recue ? "border-yellow-fluo bg-yellow-fluo/30" : (CARTE_STATUT[statutTone(r.statut)] ?? CARTE_STATUT.default),
                  coche && "ring-4 ring-coral ring-offset-1"
                )}
              >
                <span
                  className={cn(
                    "absolute left-3 top-3 z-10 flex h-6 w-6 items-center justify-center rounded-md border-2 text-sm font-bold",
                    coche ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink text-transparent"
                  )}
                  aria-hidden
                  data-coche={coche}
                >
                  ✓
                </span>
                <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-ink-raised-2">
                  {r.portraitUrl && (
                    <Image src={r.portraitUrl} alt="" fill sizes="(min-width: 1280px) 15vw, (min-width: 640px) 30vw, 45vw" className="object-cover" />
                  )}
                </div>
                <span className="text-sm font-medium leading-snug">{nomComplet(r.figurants)}</span>
                <span className="text-[11px] text-text-muted">{r.fonction ?? "Sans fonction"}</span>
                {selectStatut(r)}
                {pastilles(r)}
                {boutonFiche(r)}
              </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-text-muted">
              <tr>
                <th className="w-8 px-2 py-2"></th>
                <th className="px-2 py-2">Nom</th>
                <th className="px-2 py-2">Statut</th>
                <th className="px-2 py-2">Messages</th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {affiches.map((r) => (
                <tr
                  key={r.id}
                  data-envol={r.figurant_id}
                  className={cn(r.reponse_recue && "bg-yellow-fluo/30", cochés.has(r.id) && "outline outline-2 -outline-offset-2 outline-coral")}
                >
                  <td className="px-2 py-2">
                    <input type="checkbox" checked={cochés.has(r.id)} onChange={() => basculer(r.id)} className="h-4 w-4 accent-coral" />
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2">
                      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-ink-raised-2">
                        {r.portraitUrl && <Image src={r.portraitUrl} alt="" fill sizes="36px" className="object-cover" />}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-medium">{nomComplet(r.figurants)}</span>
                        <span className="text-[11px] text-text-muted">{r.fonction ?? "Sans fonction"}</span>
                      </div>
                    </div>
                    {bulleDe(r, true)}
                  </td>
                  <td className="w-40 px-2 py-2">{selectStatut(r)}</td>
                  <td className="px-2 py-2">
                    <div className="[&>div]:justify-start">{pastilles(r)}</div>
                  </td>
                  <td className="w-40 px-2 py-2">{boutonFiche(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

type PanneauProps = {
  actifs: Row[];
  cochés: Set<string>;
  onCochés: (s: Set<string>) => void;
  canal: Canal;
  onCanal: (c: Canal) => void;
  onEcrire: (c: Canal) => void;
  envois: EnvoiJournee[];
  etatDe: (d: EnvoiDestinataire) => EtatComplet;
  rowParFigurant: Map<string, Row>;
  ficheRow: Row | null;
  onFiche: (bookingId: string | null) => void;
  onFermer: () => void;
  maj: (id: string, changes: Parameters<typeof bulkUpdateBookings>[1]) => void;
  pending: boolean;
  erreurLigne: string | null;
  envoisParFigurant: Map<string, { envoi: EnvoiJournee; d: EnvoiDestinataire }[]>;
  messagesByFigurant: Record<string, MessageRow[]>;
  projetId: string;
  date: string;
  templates: MessageTemplate[];
  journeeLieu: string | null;
  publicOrigin: string;
  piecesModeles: Record<string, PieceJointe[]>;
};

function Panneau(props: PanneauProps) {
  const router = useRouter();
  const { actifs, cochés, onCochés, onEcrire, envois, ficheRow, onFiche, onFermer } = props;
  const [releve, setReleve] = useState<{ le: string | null; erreur?: string; enCours: boolean }>({ le: null, enCours: false });
  const choisis = actifs.filter((r) => cochés.has(r.id));
  const projetId = props.projetId;

  // Relève automatique des réponses par mail (boîte d'envoi du projet) :
  // à l'ouverture de l'onglet puis toutes les 2 minutes tant qu'il est
  // ouvert ; une tâche planifiée la fait aussi toutes les 5 min en fond.
  useEffect(() => {
    let actif = true;
    // Simple demande (src/app/api/releve), plus une action serveur : la relève peut durer plusieurs secondes, et
    // pendant ce temps aucun enregistrement (envoi, statut…) ne passait (vitesse, 12/12/2026).
    async function relever(aLOuverture: boolean) {
      if (!aLOuverture && document.hidden) return; // onglet du navigateur en arrière-plan : au prochain tour
      setReleve((r) => ({ ...r, enCours: true }));
      const res = await releverMails(projetId);
      if (!actif) return;
      if (!res) {
        setReleve((r) => ({ ...r, enCours: false }));
        return; // pas de réponse : nouvel essai au tour suivant
      }
      setReleve({ le: res.releveLe, erreur: res.erreur, enCours: false });
      // À l'ouverture, la page vient d'être lue : on ne la recharge que si la relève a trouvé du nouveau. Ensuite,
      // toutes les 2 minutes, on recharge aussi pour les mails relevés entre-temps par la tâche planifiée.
      if (!aLOuverture || res.nouvelles > 0) router.refresh();
    }
    relever(true);
    const minuteur = setInterval(() => relever(false), 2 * 60 * 1000);
    return () => {
      actif = false;
      clearInterval(minuteur);
    };
  }, [projetId, router]);

  const heureReleve = releve.le ? new Date(releve.le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-border-strong bg-ink p-4 shadow-sm lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{ficheRow ? "Messages du profil" : "Envois de la journée"}</h2>
        <button type="button" onClick={onFermer} className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold lg:hidden">
          Fermer
        </button>
      </div>

      {ficheRow ? (
        <FicheProfil {...props} r={ficheRow} onRetour={() => onFiche(null)} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {choisis.length > 0 ? (
              <>
                <span>
                  <strong>{choisis.length}</strong> personne{choisis.length > 1 ? "s" : ""} sélectionnée{choisis.length > 1 ? "s" : ""}
                </span>
                <Button variant="ghost" taille="petit" type="button" onClick={() => onCochés(new Set())}>
                  Tout désélectionner
                </Button>
              </>
            ) : (
              <span className="font-medium">Coche des profils, puis écris-leur.</span>
            )}
          </div>

          {/* Le message s'écrit dans une grande fenêtre, avec l'aperçu de ce que chaque personne recevra. */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={choisis.length === 0}
              onClick={() => onEcrire("email")}
              className="rounded-xl bg-coral py-2.5 text-sm font-semibold text-ink disabled:opacity-40"
            >
              ✉️ Écrire un mail
            </button>
            <button
              type="button"
              disabled={choisis.length === 0}
              onClick={() => onEcrire("texto")}
              className={cn("rounded-xl py-2.5 text-sm font-semibold disabled:opacity-40", BLEU_TEXTO)}
            >
              📱 Écrire un texto
            </button>
          </div>

          <p className="text-sm">
            {envois.length === 0
              ? "Aucun message d'info envoyé pour cette journée."
              : `${envois.length} message${envois.length > 1 ? "s" : ""} envoyé${envois.length > 1 ? "s" : ""} : le suivi de chacun est en bulle au-dessus des cartes.`}
          </p>
          <p className="text-[11px] text-text-muted" title="Les réponses par mail sont relevées automatiquement dans la boîte d'envoi du projet.">
            {releve.enCours ? "📥 Relève des réponses par mail…" : heureReleve ? `📥 Réponses par mail relevées à ${heureReleve} (auto)` : "📥 Relève automatique des réponses par mail"}
          </p>
          {releve.erreur && <p className="text-xs text-danger">Boîte mail du projet : {releve.erreur}</p>}
          {/* Les textos, eux, ne sont lus que sur demande (30/12/2026). */}
          <ReleveTextos onFini={() => router.refresh()} />
        </>
      )}
    </div>
  );
}

function Ecrire({
  canal,
  onCanal,
  choisis,
  templates,
  projetId,
  date,
  journeeLieu,
  publicOrigin,
  piecesModeles,
  ouverte,
  onFermer,
}: PanneauProps & { choisis: Row[]; ouverte: boolean; onFermer: () => void }) {
  const router = useRouter();
  const [titre, setTitre] = useState("");
  const [sujet, setSujet] = useState(`Infos – ${date}`);
  const [corps, setCorps] = useState("Bonjour {prenom},\n\n");
  const [avecAccuse, setAvecAccuse] = useState(true);
  const [modeleId, setModeleId] = useState<string | null>(null);
  const [retirees, setRetirees] = useState<string[]>([]);
  const pieces = (modeleId ? (piecesModeles[modeleId] ?? []) : []).filter((p) => !retirees.includes(p.id));
  const [etape, setEtape] = useState<"ecrire" | "confirmer" | "iphone" | "fait">("ecrire");
  // Mail / Texto : le fond du choix glisse de l'un à l'autre.
  const bascule = useRef<HTMLDivElement>(null);
  useBasculeGlissante(bascule, canal);
  const [bilan, setBilan] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [progression, setProgression] = useState<string | null>(null);
  const [prets, setPrets] = useState<{ envoiId: string; liste: TextoPret[] } | null>(null);
  const [pending, demarrer] = useTransition();
  const n = choisis.length;
  const texto = canal === "texto";
  const pret = n > 0 && titre.trim() !== "" && corps.trim() !== "";
  const sansContact = texto
    ? choisis.filter((r) => !telephoneInternational(r.figurants?.telephone ?? null)).length
    : choisis.filter((r) => !r.figurants?.email).length;
  const couleur = texto ? BLEU_TEXTO : "bg-coral text-ink";
  const verrouille = etape !== "ecrire";
  // Aperçu : le message tel que le recevra la personne choisie (variables remplacées).
  const [apercuId, setApercuId] = useState<string | null>(null);
  const apercu = choisis.find((r) => r.id === apercuId) ?? choisis[0] ?? null;
  const contactDe = (r: Row) => (texto ? telephoneInternational(r.figurants?.telephone ?? null) : (r.figurants?.email ?? null));
  // Variables qui resteraient vides ({lieu} sans lieu de journée, {cachet} non renseigné…) : dit avant l'envoi.
  const vides = variablesVides(`${texto ? "" : sujet}\n${corps}`, choisis.map((r) => rowTokens(r, journeeLieu)));

  async function preparer() {
    const res = await creerEnvoi({
      projetId,
      date,
      titre,
      sujet,
      corps,
      canal,
      avecAccuse,
      destinataires: choisis.map((r) => ({ figurantId: r.figurant_id!, bookingId: r.id })),
    });
    if (res.error || !res.envoiId || !res.tokens) {
      setErreur(res.error ?? "Envoi impossible.");
      return null;
    }
    return { envoiId: res.envoiId, tokens: res.tokens };
  }

  function confirmerMail() {
    setErreur(null);
    demarrer(async () => {
      const prep = await preparer();
      if (!prep) return;
      let envoyes = 0;
      let echecs = 0;
      const items = choisis.map((r) => {
        const t = prep.tokens[r.figurant_id!];
        return {
          destinataireId: t.id,
          figurantId: r.figurant_id!,
          bookingId: r.id,
          email: r.figurants?.email ?? null,
          sujet: substituteTokens(sujet, rowTokens(r, journeeLieu)),
          corps: texteFinal(corps, r, journeeLieu, avecAccuse, lienRecu(publicOrigin, t.token)),
        };
      });
      for (let i = 0; i < items.length; i += PAQUET) {
        setProgression(`Envoi… ${envoyes + echecs}/${items.length}`);
        const res = await envoyerEnvoiEmail(prep.envoiId, items.slice(i, i + PAQUET), false, pieces.map((p) => p.id));
        envoyes += res.envoyes;
        echecs += res.echecs;
        if (res.error) {
          setErreur(res.error);
          break;
        }
      }
      setProgression(null);
      // La feuille du message se plie, et un avion décolle de la carte de chaque destinataire.
      if (envoyes > 0) lancerLettre(null, false);
      if (envoyes > 0) lancerAvions(choisis.map((r) => r.figurant_id ?? ""), document.activeElement);
      const pasPartis = echecs ? `⚠ ${echecs} échec${echecs > 1 ? "s" : ""} : ouvre sa bulle pour voir pourquoi` : "";
      setBilan(
        envoyes === 0
          ? `⚠ Rien n'est parti (${echecs} échec${echecs > 1 ? "s" : ""}) : ouvre la bulle du message, au-dessus des cartes, pour voir pourquoi.`
          : `✓ Parti à ${envoyes} personne${envoyes > 1 ? "s" : ""}${pasPartis ? ` · ${pasPartis}` : ""}. Son suivi est en bulle au-dessus des cartes.`
      );
      setEtape("fait");
      router.refresh();
    });
  }

  function confirmerTexto(mode: "mac" | "iphone") {
    setErreur(null);
    demarrer(async () => {
      const prep = await preparer();
      if (!prep) return;
      const liste: TextoPret[] = choisis.map((r) => {
        const t = prep.tokens[r.figurant_id!];
        return {
          cle: t.id,
          nom: nomComplet(r.figurants),
          telephone: r.figurants?.telephone ?? null,
          texte: texteAvecLiens(texteFinal(corps, r, journeeLieu, avecAccuse, lienRecu(publicOrigin, t.token)), pieces, publicOrigin),
        };
      });
      void prolongerPiecesEnvoi(pieces.map((p) => p.id));
      if (mode === "mac") {
        const res = await textosDepuisMac(liste);
        if (res.error) {
          const suppression = await supprimerEnvoi(prep.envoiId);
          setErreur(suppression.error ? `${res.error} Le suivi créé n’a pas pu être supprimé.` : res.error);
          return;
        }
        const suivi = await marquerEnvoiTextos(
          prep.envoiId,
          liste.filter((d) => telephoneInternational(d.telephone)).map((d) => d.cle)
        );
        if (suivi.error) setErreur(`Les textos ont été mis en file, mais ${suivi.error} Vérifie avant de réessayer.`);
        if (res.enFile > 0) lancerLettre(null, false);
        if (res.enFile > 0) lancerAvions(choisis.map((r) => r.figurant_id ?? ""), document.activeElement);
        setBilan(`✓ ${res.enFile} texto${res.enFile > 1 ? "s" : ""} en file sur ton Mac (environ 10 s d'écart). Son suivi est en bulle au-dessus des cartes.`);
        setEtape("fait");
        router.refresh();
      } else {
        setPrets({ envoiId: prep.envoiId, liste });
        setEtape("iphone");
      }
    });
  }

  function lancerIphone() {
    if (!prets) return;
    textosDepuisIphone(prets.liste)
      .then(async (nb) => {
        const suivi = await marquerEnvoiTextos(
          prets.envoiId,
          prets.liste.filter((d) => telephoneInternational(d.telephone)).map((d) => d.cle)
        );
        if (suivi.error) setErreur(`Les textos ont été passés au raccourci, mais ${suivi.error} Vérifie avant de réessayer.`);
        setBilan(`✓ ${nb} texto${nb > 1 ? "s" : ""} passé${nb > 1 ? "s" : ""} au raccourci iPhone. Son suivi est en bulle au-dessus des cartes.`);
        setEtape("fait");
        router.refresh();
      })
      .catch(() => setErreur("Impossible de copier la liste sur cet appareil."));
  }

  function annulerIphone() {
    demarrer(async () => {
      if (prets) {
        const res = await supprimerEnvoi(prets.envoiId);
        if (res.error) { setErreur(res.error); return; }
        router.refresh();
      }
      setPrets(null);
      setEtape("ecrire");
    });
  }

  return (
    <Modale
      titre={texto ? "📱 Écrire un texto" : "✉️ Écrire un mail"}
      sousTitre={`${n} personne${n > 1 ? "s" : ""} cochée${n > 1 ? "s" : ""} · journée du ${formatDateLong(date)}`}
      onClose={onFermer}
      masquee={!ouverte}
      bloquee={pending}
      tresLarge
    >
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        {/* À gauche : le message. */}
        <section className="flex flex-col gap-3">
          <div ref={bascule} className="bascule grid grid-cols-2 gap-1 rounded-xl bg-ink p-1" role="tablist" aria-label="Mail ou texto">
            {(["email", "texto"] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={canal === c}
                disabled={verrouille}
                onClick={() => onCanal(c)}
                className={cn(
                  "rounded-lg py-2 text-sm font-semibold disabled:opacity-60",
                  canal === c ? (c === "email" ? "bg-coral text-ink" : BLEU_TEXTO) : "text-text hover:bg-ink-raised"
                )}
              >
                {c === "email" ? "✉️ Mail" : "📱 Texto"}
              </button>
            ))}
          </div>
          {templates.length > 0 && !verrouille && (
            <SelectMenu
              value=""
              onChange={(e) => {
                const t = templates.find((x) => x.id === e.target.value);
                if (!t) return;
                setSujet(t.sujet);
                setCorps(t.corps);
                setModeleId(t.id);
                setRetirees([]);
                if (!titre.trim()) setTitre(t.nom.replace(/^.*·\s*/, ""));
              }}
              aria-label="Partir d'un modèle"
              className="w-full rounded-lg border-2 border-border-strong bg-ink px-3 py-2 text-sm font-semibold text-text"
            >
              <option value="">📄 Partir d&apos;un modèle…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {nomModele(t)}
                </option>
              ))}
            </SelectMenu>
          )}
          <PiecesDuMessage pieces={pieces} onRetirer={verrouille ? undefined : (id) => setRetirees((r) => [...r, id])} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Nom du message (pour le retrouver dans le suivi)
            <Input data-requis value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Parking, Horaire avancé, Tenue…" maxLength={80} disabled={verrouille} />
          </label>
          {!texto && (
            <label className="flex flex-col gap-1 text-sm font-medium">
              Objet
              <Input value={sujet} onChange={(e) => setSujet(e.target.value)} disabled={verrouille} />
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm font-medium">
            {texto ? "Texto" : "Message"}
            <Textarea data-lettre data-requis rows={texto ? 6 : 12} value={corps} onChange={(e) => setCorps(e.target.value)} disabled={verrouille} />
            <span className="text-xs font-normal text-text-muted">
              {"{prenom} {date} {heure} {lieu} {fonction} {cachet} {signature}"} sont remplacés pour chaque personne
              {texto ? ` · ${corps.length} caractères` : ""}
            </span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={avecAccuse} onChange={(e) => setAvecAccuse(e.target.checked)} disabled={verrouille} />
            Demander un « 👍 Bien reçu » (lien en un clic)
          </label>
        </section>

        {/* À droite : qui le reçoit, et ce que chacun·e lira vraiment. */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">
              Destinataires ({n}){sansContact > 0 ? ` · ⚠ ${sansContact} sans ${texto ? "numéro de portable" : "email"}` : ""}
            </span>
            {n === 0 ? (
              <p className="text-sm">Personne n&apos;est coché : ferme cette fenêtre et coche des profils (ton message est gardé).</p>
            ) : (
              <p className="max-h-28 overflow-y-auto text-sm leading-relaxed">
                {choisis.map((r, i) => (
                  <span key={r.id}>
                    {i > 0 && ", "}
                    {contactDe(r) ? (
                      nomComplet(r.figurants)
                    ) : (
                      <strong className="text-danger">
                        ⚠ {nomComplet(r.figurants)} (sans {texto ? "numéro" : "email"}, ne recevra rien)
                      </strong>
                    )}
                  </span>
                ))}
              </p>
            )}
          </div>

          {apercu && (
            <div className="flex flex-col gap-2">
              <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                Aperçu pour
                <SelectMenu
                  value={apercu.id}
                  onChange={(e) => setApercuId(e.target.value)}
                  aria-label="Voir le message tel que le recevra cette personne"
                  className="rounded-lg border-2 border-border-strong bg-ink px-3 py-1.5 text-sm font-semibold text-text"
                >
                  {choisis.map((r) => (
                    <option key={r.id} value={r.id}>
                      {nomComplet(r.figurants)}
                    </option>
                  ))}
                </SelectMenu>
              </label>
              <div className="apercu-message flex flex-col gap-2 rounded-2xl border-2 border-border-strong bg-ink px-4 py-3 text-sm">
                <span className="text-xs">
                  <strong>À :</strong> {contactDe(apercu) ?? `⚠ pas ${texto ? "de numéro de portable" : "d'email"}`}
                </span>
                {!texto && (
                  <span className="text-xs">
                    <strong>Objet :</strong> {substituteTokens(sujet, rowTokens(apercu, journeeLieu))}
                  </span>
                )}
                <p className="whitespace-pre-wrap break-words border-t border-border pt-2">
                  {texteFinal(corps, apercu, journeeLieu, avecAccuse, LIEN_PERSONNEL)}
                </p>
                {pieces.length > 0 && (
                  <span className="text-xs text-text-muted">
                    + {pieces.length} pièce{pieces.length > 1 ? "s" : ""} jointe{pieces.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              {!texto && etape === "ecrire" && (
                <BoutonEssai
                  projetId={projetId}
                  pour={nomComplet(apercu.figurants)}
                  disabled={!corps.trim()}
                  pieceIds={pieces.map((p) => p.id)}
                  message={() => ({
                    sujet: substituteTokens(sujet, rowTokens(apercu, journeeLieu)),
                    corps: texteFinal(corps, apercu, journeeLieu, avecAccuse, LIEN_PERSONNEL),
                  })}
                />
              )}
              {vides.map((v) => (
                <p key={v.variable} role="status" className="text-sm font-semibold text-danger">
                  ⚠ {`{${v.variable}}`} est vide pour {v.nb === n ? "tout le monde" : `${v.nb} personne${v.nb > 1 ? "s" : ""}`} : le message
                  partira avec un blanc à cet endroit.
                </p>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-3">
        {erreur && <p role="alert" className="text-sm text-danger">{erreur}</p>}
        {etape === "ecrire" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              {pret ? "Relis l'aperçu, puis envoie : une confirmation est demandée." : n === 0 ? "Coche d'abord des profils." : "Donne un nom au message et écris-le pour pouvoir l'envoyer."}
            </span>
            <button
              type="button"
              disabled={!pret}
              onClick={() => setEtape("confirmer")}
              className={cn("rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-40", couleur)}
            >
              {texto ? "📱" : "✉️"} Envoyer à {n} personne{n > 1 ? "s" : ""}
            </button>
          </div>
        )}
        {etape === "confirmer" && (
          <div className={cn("flex flex-col gap-2 rounded-xl border-2 bg-ink p-3 text-sm", texto ? "border-[#2563eb]" : "border-coral")}>
            <p>
              Envoyer <strong>« {titre} »</strong> {texto ? "en texto" : "par mail"} à <strong>{n}</strong> personne{n > 1 ? "s" : ""} ?
              {sansContact > 0 && (
                <span className="block text-xs text-danger">
                  {sansContact} sans {texto ? "numéro de portable" : "email"} : pas envoyé{sansContact > 1 ? "s" : ""}.
                </span>
              )}
            </p>
            {progression && <p className="text-xs text-text-muted">{progression}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" disabled={pending} onClick={() => setEtape("ecrire")} className="flex-1">
                Modifier
              </Button>
              {texto ? (
                <>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => confirmerTexto("iphone")}
                    className={cn("flex-1 rounded-full py-2 text-sm font-semibold disabled:opacity-50", couleur)}
                  >
                    📱 Depuis l&apos;iPhone
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => confirmerTexto("mac")}
                    className={cn("flex-1 rounded-full py-2 text-sm font-semibold disabled:opacity-50", couleur)}
                  >
                    💻 Depuis le Mac
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={confirmerMail}
                  className={cn("flex-1 rounded-full py-2 text-sm font-semibold disabled:opacity-50", couleur)}
                >
                  {pending ? "Envoi…" : "Confirmer l'envoi"}
                </button>
              )}
            </div>
          </div>
        )}
        {etape === "iphone" && (
          <div className="flex flex-col gap-2 rounded-xl border-2 border-[#2563eb] bg-ink p-3 text-sm">
            <p>Textes prêts. Appuie pour copier la liste et lancer le raccourci « {NOM_RACCOURCI} » (site ouvert sur l&apos;iPhone).</p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={annulerIphone} className="flex-1">
                Annuler
              </Button>
              <button type="button" onClick={lancerIphone} className={cn("flex-1 rounded-full py-2 text-sm font-semibold", couleur)}>
                📱 Lancer le raccourci
              </button>
            </div>
          </div>
        )}
        {etape === "fait" && (
          <div className="flex flex-col gap-2 text-sm">
            <p role="status" className="font-semibold">{bilan}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  setEtape("ecrire");
                  setTitre("");
                  setBilan(null);
                }}
              >
                Écrire un autre message
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setEtape("ecrire");
                  setTitre("");
                  setBilan(null);
                  onFermer();
                }}
              >
                Fermer
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modale>
  );
}

function SuiviEnvoi({ envoi, etatDe, rowParFigurant, onFiche, journeeLieu, publicOrigin }: PanneauProps & { envoi: EnvoiJournee }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [pending, demarrer] = useTransition();
  const [info, setInfo] = useState<string | null>(null);
  const { confirmer, fenetre } = useConfirmation();

  const lignes = trierParNom(
    envoi.destinataires.map((d) => ({ d, r: rowParFigurant.get(d.figurant_id), ...etatDe(d) })),
    (l) => l.r?.figurants
  );
  const de = (e: Etat) => lignes.filter((l) => l.etat === e);
  const compte = (e: Etat) => de(e).length;
  const aRelancer = lignes.filter((l) => l.etat === "attente" && l.r);
  const icone = envoi.canal === "texto" ? "📱" : "✉️";
  const nomDe = (l: (typeof lignes)[number]) => (l.r ? nomComplet(l.r.figurants) : "Profil retiré de la journée");

  // Un envoi groupé ne repart jamais sans confirmation, avec les noms sous les yeux.
  async function relancer() {
    const n = aRelancer.length;
    const ok = await confirmer({
      titre: `Relancer ${n} personne${n > 1 ? "s" : ""} ${envoi.canal === "email" ? "par mail" : "par texto (depuis ton Mac)"} ?`,
      detail: (
        <>
          Le même message repart, précédé de « Rappel : », à : <strong>{aRelancer.map(nomDe).join(", ")}</strong>.
        </>
      ),
      bouton: `Oui, relancer ${n > 1 ? `les ${n}` : "cette personne"}`,
      reversible: true,
    });
    if (!ok) return;
    if (envoi.canal === "email") relancerMail();
    else relancerTextosMac();
  }

  async function supprimer() {
    const ok = await confirmer({
      titre: `Supprimer le suivi de « ${envoi.titre} » ?`,
      detail: "Les messages restent dans l'historique de chaque profil ; seul le suivi (qui a répondu, qui est sans nouvelles) disparaît.",
      bouton: "Oui, supprimer le suivi",
      efface: `efface-${envoi.id}`,
    });
    if (!ok) return;
    demarrer(async () => {
      const res = await supprimerEnvoi(envoi.id);
      if (res.error) {
        setInfo(`⚠ ${res.error}`);
        return;
      }
      setOuvert(false);
      router.refresh();
    });
  }

  function relancerMail() {
    demarrer(async () => {
      const res = await envoyerEnvoiEmail(
        envoi.id,
        aRelancer.map(({ d, r }) => ({
          destinataireId: d.id,
          figurantId: d.figurant_id,
          bookingId: d.booking_id,
          email: r!.figurants?.email ?? null,
          sujet: `Rappel : ${substituteTokens(envoi.sujet, rowTokens(r!, journeeLieu))}`,
          corps: texteFinal(envoi.corps, r!, journeeLieu, envoi.avec_accuse, lienRecu(publicOrigin, d.token)),
        })),
        true
      );
      // On dit aussi ce qui n'est pas parti : « 0 relance envoyée » seul laissait croire que tout allait bien.
      const partis = res.envoyes > 0 ? `🔁 ${res.envoyes} relance${res.envoyes > 1 ? "s" : ""} envoyée${res.envoyes > 1 ? "s" : ""}.` : "";
      const rates = res.echecs > 0 ? `⚠ ${res.echecs} relance${res.echecs > 1 ? "s" : ""} pas partie${res.echecs > 1 ? "s" : ""} (adresse manquante ou envoi refusé).` : "";
      setInfo(res.error ? `⚠ ${res.error}` : [partis, rates].filter(Boolean).join(" ") || "Aucune relance à envoyer.");
      router.refresh();
    });
  }

  function relancerTextosMac() {
    demarrer(async () => {
      const liste: TextoPret[] = aRelancer.map(({ d, r }) => ({
        cle: d.id,
        nom: nomComplet(r!.figurants),
        telephone: r!.figurants?.telephone ?? null,
        texte: `Rappel : ${texteFinal(envoi.corps, r!, journeeLieu, envoi.avec_accuse, lienRecu(publicOrigin, d.token))}`,
      }));
      const res = await textosDepuisMac(liste);
      if (res.error) {
        setInfo(`⚠ ${res.error}`);
        return;
      }
      const suivi = await marquerEnvoiTextos(envoi.id, liste.map((x) => x.cle), true);
      if (suivi.error) {
        setInfo(`⚠ Textos en file, mais ${suivi.error} Vérifie avant de réessayer.`);
        router.refresh();
        return;
      }
      setInfo(`🔁 ${res.enFile} relance${res.enFile > 1 ? "s" : ""} en file sur ton Mac.`);
      router.refresh();
    });
  }

  function basculerRecu(id: string, recu: boolean) {
    demarrer(async () => {
      const res = await marquerRecu(id, recu);
      setInfo(res.error ? `⚠ ${res.error}` : null);
      if (!res.error) router.refresh();
    });
  }

  // Lien vers la fiche de la personne (tout son historique) : la fenêtre se ferme pour la laisser voir.
  function nomCliquable(l: (typeof lignes)[number]) {
    return (
      <button
        type="button"
        disabled={!l.r}
        onClick={() => {
          if (!l.r) return;
          setOuvert(false);
          onFiche(l.r.id);
        }}
        className="text-left text-sm font-semibold underline decoration-border-strong underline-offset-2 disabled:no-underline"
      >
        {nomDe(l)}
      </button>
    );
  }

  function boutonRecu(d: EnvoiDestinataire) {
    return (
      <button
        type="button"
        aria-pressed={!!d.accuse_le}
        disabled={pending}
        onClick={() => basculerRecu(d.id, !d.accuse_le)}
        className={cn(
          "rounded-full border-2 px-2.5 py-0.5 text-xs font-semibold disabled:opacity-50",
          d.accuse_le ? "border-turquoise bg-turquoise text-white" : "border-border-strong bg-ink text-text hover:border-text"
        )}
      >
        {d.accuse_le ? "Reçu" : "Marquer reçu"}
      </button>
    );
  }

  const titreSection = "text-sm font-semibold";
  const resume = [
    `💬 ${compte("repondu")} réponse${compte("repondu") > 1 ? "s" : ""}`,
    `⏳ ${compte("attente")} sans nouvelles`,
    `✓ ${compte("recu")} bien reçu`,
    ...(compte("echec") > 0 ? [`⚠ ${compte("echec")} échec${compte("echec") > 1 ? "s" : ""}`] : []),
    ...(compte("non_envoye") > 0 ? [`${compte("non_envoye")} pas envoyé${compte("non_envoye") > 1 ? "s" : ""}`] : []),
  ];

  return (
    <>
      {/* La bulle : le message et ce qu'il a donné, en une ligne. */}
      <button
        type="button"
        id={`efface-${envoi.id}`}
        onClick={() => setOuvert(true)}
        aria-label={`Suivi de « ${envoi.titre} » : ${resume.join(", ")}. Ouvrir le détail`}
        className="bulle-envoi flex w-full max-w-[17rem] flex-col gap-0.5 rounded-2xl border-2 border-border-strong bg-ink px-3 py-2 text-left shadow-sm hover:border-text max-sm:max-w-none"
      >
        <span className="line-clamp-1 text-sm font-semibold">
          {icone} {envoi.titre}
        </span>
        <span className="text-[11px] text-text-muted">
          {formatDateTime(envoi.created_at)}
          {envoi.auteur ? ` · ${envoi.auteur}` : ""}
        </span>
        <span className="flex flex-wrap gap-x-2 text-[11px] font-semibold">
          {resume.map((x) => (
            <span key={x} className="whitespace-nowrap">
              {x}
            </span>
          ))}
        </span>
      </button>

      {ouvert && (
        <Modale
          titre={`${icone} ${envoi.titre}`}
          sousTitre={`Envoyé le ${formatDateTime(envoi.created_at)}${envoi.auteur ? ` par ${envoi.auteur}` : ""} · ${lignes.length} destinataire${lignes.length > 1 ? "s" : ""}`}
          onClose={() => setOuvert(false)}
          bloquee={pending}
          large
        >
          <div className="flex flex-col gap-4">
            {info && <p role="status" className="text-sm font-semibold">{info}</p>}

            {/* D'abord celles et ceux dont on est sans nouvelles : la relance est là, visible. */}
            <section className="flex flex-col gap-2 rounded-2xl border border-border-strong bg-ink-raised px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={titreSection}>⏳ Sans nouvelles ({compte("attente")})</h4>
                {aRelancer.length > 0 && (
                  <Button type="button" taille="petit" disabled={pending} onClick={relancer}>
                    🔁 Relancer {aRelancer.length > 1 ? `les ${aRelancer.length}` : "cette personne"}
                    {envoi.canal === "texto" ? " (Mac)" : ""}
                  </Button>
                )}
              </div>
              {compte("attente") === 0 ? (
                <p className="text-sm text-text-muted">Tout le monde a donné signe de vie.</p>
              ) : (
                de("attente").map((l) => (
                  <div key={l.d.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      {nomCliquable(l)}
                      {l.d.relances > 0 && (
                        <span className="text-xs text-text-muted">
                          déjà relancé·e {l.d.relances} fois
                          {l.d.derniere_relance_le ? `, le ${formatDateTime(l.d.derniere_relance_le)}` : ""}
                        </span>
                      )}
                    </span>
                    {boutonRecu(l.d)}
                  </div>
                ))
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h4 className={titreSection}>💬 Ont répondu ({compte("repondu")})</h4>
              {compte("repondu") === 0 ? (
                <p className="text-sm text-text-muted">Pas encore de réponse écrite.</p>
              ) : (
                de("repondu").map((l) => (
                  <div key={l.d.id} className="flex flex-col gap-1 rounded-2xl border-2 border-border-strong bg-ink px-4 py-2.5">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      {nomCliquable(l)}
                      {l.reponse && <span className="text-[11px] text-text-muted">{formatDateTime(l.reponse.created_at)}</span>}
                    </span>
                    {l.reponse && (
                      <>
                        <p className="whitespace-pre-wrap break-words text-sm">{texteSansCitation(l.reponse.corps)}</p>
                        <BoutonLuGmail m={l.reponse} />
                      </>
                    )}
                  </div>
                ))
              )}
            </section>

            {compte("recu") > 0 && (
              <section className="flex flex-col gap-2">
                <h4 className={titreSection}>✓ Bien reçu ({compte("recu")})</h4>
                {de("recu").map((l) => (
                  <div key={l.d.id} className="flex flex-wrap items-center justify-between gap-2">
                    {nomCliquable(l)}
                    {boutonRecu(l.d)}
                  </div>
                ))}
              </section>
            )}

            {compte("echec") + compte("non_envoye") > 0 && (
              <section className="flex flex-col gap-2">
                <h4 className={titreSection}>⚠ Pas parti ({compte("echec") + compte("non_envoye")})</h4>
                {[...de("echec"), ...de("non_envoye")].map((l) => (
                  <div key={l.d.id} className="flex flex-wrap items-baseline gap-x-2">
                    {nomCliquable(l)}
                    <span className="text-xs text-danger">{l.d.erreur ?? "Pas envoyé"}</span>
                  </div>
                ))}
              </section>
            )}

            <details className="text-sm">
              <summary className="cursor-pointer text-sm font-semibold">Voir le message envoyé</summary>
              <p className="mt-2 whitespace-pre-line rounded-xl bg-ink-raised p-3 text-sm">{envoi.corps}</p>
            </details>
            <div className="flex justify-between gap-2 border-t border-border pt-3">
              <Button variant="ghostDanger" taille="petit" type="button" disabled={pending} onClick={supprimer}>
                Supprimer ce suivi
              </Button>
              <Button variant="ghost" type="button" onClick={() => setOuvert(false)}>
                Fermer
              </Button>
            </div>
          </div>
        </Modale>
      )}
      {fenetre}
    </>
  );
}

function FicheProfil({
  r,
  onRetour,
  maj,
  pending,
  erreurLigne,
  envoisParFigurant,
  etatDe,
  messagesByFigurant,
  projetId,
  date,
  journeeLieu,
}: PanneauProps & { r: Row; onRetour: () => void }) {
  const router = useRouter();
  const [reponse, setReponse] = useState("");
  const [etatEnvoi, setEtatEnvoi] = useState<string | null>(null);
  const [envoiPending, demarrer] = useTransition();
  const [recuPending, demarrerRecu] = useTransition();
  const [erreurRecu, setErreurRecu] = useState<string | null>(null);
  const envoisProfil = envoisParFigurant.get(r.figurant_id ?? "") ?? [];
  // Historique rangé : par journée, puis par message envoyé, chacun avec les réponses qu'il a reçues.
  const historique = rangerHistorique(
    messagesByFigurant[r.figurant_id ?? ""] ?? [],
    date,
    envoisProfil.map(({ envoi, d }) => ({
      titre: envoi.titre,
      envoyeLe: d.envoye_le,
      relanceLe: d.derniere_relance_le,
      texte: substituteTokens(envoi.corps, rowTokens(r, journeeLieu)),
      creeLe: envoi.created_at,
    }))
  );
  const tone = statutTone(r.statut);
  const prenom = formatPrenom(r.figurants?.prenom);
  const tel = telephoneInternational(r.figurants?.telephone ?? null);

  // Son dernier mail reçu : notre réponse part dans la même conversation, comme depuis la messagerie.
  const dernierMailRecu = [...(messagesByFigurant[r.figurant_id ?? ""] ?? [])]
    .filter((m) => m.sender === "figurant" && !!m.mail_message_id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  function repondreMail() {
    if (!reponse.trim() || !r.figurants?.email) return;
    demarrer(async () => {
      const res = await recordBookingMessage(
        r.figurant_id!,
        reponse.trim(),
        r.figurants!.email,
        `Re : ${r.projets?.nom ?? "tournage"}`,
        projetId,
        r.id,
        undefined,
        dernierMailRecu?.id ?? null
      );
      setEtatEnvoi(
        res?.error
          ? `⚠ ${res.error}`
          : dernierMailRecu
            ? "✓ Mail envoyé en réponse à son mail : il arrive dans la même conversation."
            : "✓ Mail envoyé, il apparaît dans la conversation."
      );
      if (!res?.error) setReponse("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={onRetour} className="self-start rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-sm font-semibold">
        ← Tous les envois
      </button>
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-ink-raised-2">
          {r.portraitUrl && <Image src={r.portraitUrl} alt="" fill sizes="56px" className="object-cover" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="font-semibold">{nomComplet(r.figurants)}</span>
          <span className="text-xs text-text-muted">{r.fonction ?? "Sans fonction"}</span>
          <SelectMenu
            value={r.statut}
            disabled={pending}
            onChange={(e) => maj(r.id, { statut: e.target.value as BookingStatut })}
            aria-label="Statut"
            className={cn("w-full rounded-full border-0 px-3 py-1.5 text-center text-xs font-semibold", SELECT_STATUT[tone] ?? SELECT_STATUT.default)}
          >
            {STATUTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </SelectMenu>
        </div>
      </div>
      <ContactIcons telephone={r.figurants?.telephone} email={r.figurants?.email} variant="inline" />
      {erreurLigne && <p className="text-xs text-danger">{erreurLigne}</p>}
      {erreurRecu && <p role="alert" className="text-xs text-danger">{erreurRecu}</p>}

      <span className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Réponses aux messages</span>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-ink-raised px-3 py-2 text-sm">
          <span>Proposition de booking</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => maj(r.id, { reponse_booking: !r.reponse_booking })}
            title="Coché : la personne passe en CONFIRMÉ"
            className={cn(
              "rounded-full border-2 border-turquoise px-2.5 py-0.5 text-xs font-semibold disabled:opacity-50",
              r.reponse_booking ? "bg-turquoise text-white" : "bg-ink text-turquoise"
            )}
          >
            {r.reponse_booking ? "✓ Répondu booking" : "Répondu booking → CONFIRMÉ"}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-lg bg-ink-raised px-3 py-2 text-sm">
          <span>
            Convocation{!r.convocation_envoyee && <span className="text-text-muted"> (pas encore envoyée)</span>}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => maj(r.id, { reponse_recue: !r.reponse_recue })}
            title="Coché : la carte passe en jaune (BIEN REÇU)"
            className={cn(
              "rounded-full border-2 border-yellow px-2.5 py-0.5 text-xs font-semibold disabled:opacity-50",
              r.reponse_recue ? "bg-yellow text-white" : "bg-ink text-yellow"
            )}
          >
            {r.reponse_recue ? "✓ Répondu convocation" : "Répondu convocation"}
          </button>
        </div>
        {envoisProfil.map(({ envoi, d }) => {
          const { etat } = etatDe(d);
          return (
            <div key={envoi.id} className="flex items-center justify-between gap-2 rounded-lg bg-ink-raised px-3 py-2 text-sm">
              <span>
                {envoi.canal === "texto" ? "📱" : "✉️"} {envoi.titre}
              </span>
              {etat === "attente" || etat === "recu" ? (
                <button
                  type="button"
                  disabled={recuPending}
                  onClick={() =>
                    demarrerRecu(async () => {
                      const res = await marquerRecu(d.id, !d.accuse_le);
                      setErreurRecu(res.error ?? null);
                      if (!res.error) router.refresh();
                    })
                  }
                  className={cn(
                    "rounded-full border-2 border-turquoise px-2.5 py-0.5 text-xs font-semibold disabled:opacity-50",
                    d.accuse_le ? "bg-turquoise text-white" : "bg-ink text-turquoise"
                  )}
                >
                  {d.accuse_le ? "✓ Reçu" : "Marquer reçu"}
                </button>
              ) : (
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", ETATS[etat].classe)}>{ETATS[etat].label}</span>
              )}
            </div>
          );
        })}
      </div>

      <span className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Historique des messages</span>
      {historique.length === 0 ? (
        <p className="text-sm text-text-muted">Aucun message échangé pour l&apos;instant.</p>
      ) : (
        historique.map((g) => (
          <section key={g.journee ?? "hors-journee"} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">
              {g.ici ? `📅 Cette journée · ${formatDateLong(date)}` : g.journee ? `📅 Journée du ${formatDateLong(g.journee)}` : "💬 Hors journée"}
            </h3>
            {g.fils.map((f) => (
              <div key={f.cle} className="fil-historique flex flex-col gap-1.5 rounded-xl border border-border-strong bg-ink-raised p-2.5">
                {f.message ? (
                  <details>
                    <summary className="cursor-pointer text-sm">
                      <span className="font-semibold">
                        {f.titreEnvoi ? `${f.titreEnvoi}${f.relance ? " (relance)" : ""}` : f.message.sujet || categorieLabel(f.message.categorie)}
                      </span>
                      <span className="block text-[11px] text-text-muted">
                        {f.titreEnvoi ? "Message d'info" : categorieLabel(f.message.categorie)} · envoyé le {formatDateTime(f.message.created_at)}
                        {f.message.auteur ? ` · ${f.message.auteur}` : ""}
                      </span>
                      {/* Le début du message, pour le reconnaître sans le déplier. */}
                      <span className="line-clamp-1 text-xs">{f.message.corps.replace(/\s+/g, " ").trim()}</span>
                    </summary>
                    <p className="mt-1.5 whitespace-pre-line break-words rounded-lg bg-ink p-2 text-sm">{f.message.corps}</p>
                  </details>
                ) : (
                  <span className="text-sm font-semibold">Message reçu sans envoi de notre part</span>
                )}
                {f.reponses.length === 0 ? (
                  <span className="text-[11px] text-text-muted">Pas de réponse écrite.</span>
                ) : (
                  f.reponses.map((m) => (
                    <div key={m.id} className="flex flex-col gap-0.5 rounded-2xl rounded-bl-sm border-2 border-border-strong bg-ink px-3 py-2 text-sm">
                      <span className="text-[10px] text-text-muted">
                        💬 {prenom} · {formatDateTime(m.created_at)}
                      </span>
                      <span className="whitespace-pre-wrap break-words">{texteSansCitation(m.corps)}</span>
                      <BoutonLuGmail m={m} />
                    </div>
                  ))
                )}
              </div>
            ))}
          </section>
        ))
      )}

      <div className="flex flex-col gap-2 rounded-xl bg-ink-raised p-3">
        <Textarea data-lettre rows={2} value={reponse} onChange={(e) => setReponse(e.target.value)} placeholder={`Répondre à ${prenom}…`} />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={envoiPending || !reponse.trim() || !r.figurants?.email}
            onClick={repondreMail}
            className="rounded-full bg-coral py-2 text-sm font-semibold text-ink disabled:opacity-40"
          >
            ✉️ Par mail
          </button>
          <a
            href={tel && reponse.trim() ? `sms:${tel}&body=${encodeURIComponent(reponse.trim())}` : undefined}
            aria-disabled={!tel || !reponse.trim()}
            className={cn("rounded-full py-2 text-center text-sm font-semibold", BLEU_TEXTO, (!tel || !reponse.trim()) && "pointer-events-none opacity-40")}
          >
            📱 Par texto
          </a>
        </div>
        {r.figurants?.email && (
          <p className="text-[11px] text-text-muted">
            {dernierMailRecu
              ? `Par mail, ta réponse part en réponse à son dernier mail (${formatDateTime(dernierMailRecu.created_at)}), avec son message recopié dessous.`
              : "Par mail, ta réponse part en nouveau mail : rien de sa part n'est arrivé par mail."}
          </p>
        )}
        {etatEnvoi && <p className="text-xs font-medium">{etatEnvoi}</p>}
      </div>
    </div>
  );
}
