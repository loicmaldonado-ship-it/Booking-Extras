// Fenêtre d'équipe (11/12/2026) — partie pure : types, regroupement des envois et formulation des lignes d'activité.
// Aucune lecture de base ici (module importable tel quel dans les tests).

export type SectionActivite = "casting" | "booking";

// Un fil de discussion : « general » (toute l'équipe) ou l'identifiant d'un projet.
export const FIL_GENERAL = "general";
export const TEXTE_MAX = 2000;

export type FilEquipe = { cle: string; nom: string; nonLus: number };

// Réactions proposées sous un message (13/12/2026, Loïc : « liker et mettre des emojis au message »). Le pouce d'abord.
export const REACTIONS = ["👍", "❤️", "😂", "😮", "🙏", "✅"] as const;
export const estReaction = (x: unknown): x is (typeof REACTIONS)[number] => typeof x === "string" && (REACTIONS as readonly string[]).includes(x);

// Une réaction posée sur un message : combien, par qui (noms écrits, jamais la couleur seule), et si j'en fais partie.
export type ReactionMessage = { emoji: string; nb: number; moi: boolean; qui: string[] };

// Pièce d'un message (13/12/2026, Loïc : « déposer des vocaux », « envoyer des gifs ») : un vocal enregistré dans le
// navigateur, ou une image (GIF compris). Le fichier se lit par /api/equipe/piece/<id du message>.
export type GenrePiece = "vocal" | "image";
export type PieceMessage = { genre: GenrePiece; duree: number | null };
export const VOCAL_MAX_S = 120;
export const PIECE_MAX_OCTETS = 10 * 1024 * 1024;
// Types acceptés, les mêmes que ceux de l'espace de stockage (migration 20261213000004).
export const TYPES_PIECE: Record<string, { genre: GenrePiece; ext: string }> = {
  "audio/mp4": { genre: "vocal", ext: "m4a" },
  "audio/webm": { genre: "vocal", ext: "webm" },
  "audio/ogg": { genre: "vocal", ext: "ogg" },
  "audio/mpeg": { genre: "vocal", ext: "mp3" },
  "image/gif": { genre: "image", ext: "gif" },
  "image/png": { genre: "image", ext: "png" },
  "image/jpeg": { genre: "image", ext: "jpg" },
  "image/webp": { genre: "image", ext: "webp" },
};
// « audio/webm;codecs=opus » → « audio/webm » : l'espace de stockage compare le type sans ses précisions.
export const typeSimple = (mime: string) => mime.split(";")[0].trim().toLowerCase();

// Dossier d'un fil dans l'espace de stockage, puis un sous-dossier par personne : <fil>/<personne>/<fichier>.
const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// Le chemin annoncé à l'envoi d'un message doit être celui que le serveur a préparé pour CE fil, CETTE personne et
// CE genre de pièce : jamais le fichier d'un autre fil ni celui d'un·e collègue.
export function cheminPieceValide(chemin: unknown, dossier: string, profilId: string, genre: GenrePiece): boolean {
  if (typeof chemin !== "string") return false;
  const prefixe = `${dossier}/${profilId}/`;
  if (!chemin.startsWith(prefixe)) return false;
  const extensions = Object.values(TYPES_PIECE).filter((t) => t.genre === genre).map((t) => t.ext);
  return new RegExp(`^${ID}\\.(${extensions.join("|")})$`, "i").test(chemin.slice(prefixe.length));
}

// « 0:07 », « 1:32 ».
export const dureeCourte = (secondes: number) => `${Math.floor(secondes / 60)}:${String(Math.round(secondes) % 60).padStart(2, "0")}`;

// Ce qu'on écrit d'un message quand il faut le résumer en une ligne (aperçu, message en cours d'envoi).
export function apercuMessage(texte: string, genre: GenrePiece | null): string {
  return texte.trim() || (genre === "vocal" ? "🎤 Message vocal" : genre === "image" ? "🖼️ Image" : "");
}

// `photo` : adresse de la photo de profil de l'auteur·e (celle de sa fiche membre), ou null — on montre alors ses initiales.
// `enAttente` : message affiché tout de suite à l'envoi, pas encore confirmé par le serveur.
export type MessageEquipe = {
  id: string;
  auteurId: string | null;
  auteur: string;
  photo: string | null;
  texte: string;
  le: string;
  deMoi: boolean;
  reactions: ReactionMessage[];
  piece: PieceMessage | null;
  enAttente?: boolean;
};

// Un fil tel que le serveur le rend : ses messages et les personnes en train d'y écrire (noms complets).
export type FilLuEquipe = { error?: string; messages: MessageEquipe[]; ecrivent: string[]; vuPar?: VuPar | null };

// « Vu par » (13/12/2026, Loïc : « ajoute vu par la personne ») : qui a ouvert la discussion depuis mon dernier message.
// `id` : ce message ; `noms` : les collègues qui l'ont vu (noms complets), liste vide tant que personne ne l'a ouvert.
export type VuPar = { id: string; noms: string[] };

// « ✓ Vu par Marie KERJEAN », « ✓ Vu par Marie KERJEAN et Jodie RICCOBONO », « ✓ Vu par 3 personnes ».
export function phraseVu(noms: string[]): string {
  if (noms.length === 0) return "Envoyé · pas encore vu";
  if (noms.length === 1) return `✓ Vu par ${noms[0]}`;
  if (noms.length === 2) return `✓ Vu par ${noms[0]} et ${noms[1]}`;
  return `✓ Vu par ${noms.length} personnes`;
}

// Réactions rangées par message, dans l'ordre de la liste proposée. « Toi » en tête quand j'en fais partie.
export function regrouperReactions(
  lignes: { message_id: string; profile_id: string; emoji: string }[],
  moi: string,
  noms: ReadonlyMap<string, string>
): Map<string, ReactionMessage[]> {
  const parMessage = new Map<string, Map<string, ReactionMessage>>();
  for (const l of lignes) {
    const parEmoji = parMessage.get(l.message_id) ?? new Map<string, ReactionMessage>();
    parMessage.set(l.message_id, parEmoji);
    const r = parEmoji.get(l.emoji) ?? { emoji: l.emoji, nb: 0, moi: false, qui: [] };
    parEmoji.set(l.emoji, r);
    r.nb += 1;
    if (l.profile_id === moi) {
      r.moi = true;
      r.qui.unshift("Toi");
    } else r.qui.push(noms.get(l.profile_id) ?? "Membre de l'équipe");
  }
  const rang = (e: string) => {
    const i = (REACTIONS as readonly string[]).indexOf(e);
    return i < 0 ? REACTIONS.length : i;
  };
  return new Map([...parMessage].map(([id, parEmoji]) => [id, [...parEmoji.values()].sort((a, b) => rang(a.emoji) - rang(b.emoji))]));
}

// Ma réaction ajoutée ou retirée tout de suite à l'écran, sans attendre la réponse du serveur.
export function basculerReactionLocale(messages: MessageEquipe[], id: string, emoji: string): MessageEquipe[] {
  return messages.map((m) => {
    if (m.id !== id) return m;
    const actuelle = m.reactions.find((r) => r.emoji === emoji);
    if (actuelle?.moi) {
      const reste = { ...actuelle, nb: actuelle.nb - 1, moi: false, qui: actuelle.qui.filter((q) => q !== "Toi") };
      return { ...m, reactions: m.reactions.flatMap((r) => (r.emoji !== emoji ? [r] : reste.nb > 0 ? [reste] : [])) };
    }
    if (actuelle) {
      return { ...m, reactions: m.reactions.map((r) => (r.emoji === emoji ? { ...r, nb: r.nb + 1, moi: true, qui: ["Toi", ...r.qui] } : r)) };
    }
    return { ...m, reactions: [...m.reactions, { emoji, nb: 1, moi: true, qui: ["Toi"] }] };
  });
}

// Empreinte de ce que la discussion montre : sert à ne rien redessiner quand un relevé rapporte la même chose.
export function signatureFil(messages: MessageEquipe[]): string {
  return messages.map((m) => `${m.id}:${m.reactions.map((r) => `${r.emoji}${r.nb}${r.moi ? "m" : ""}`).join("")}`).join("|");
}

// « Marie KERJEAN écrit », « Marie KERJEAN et Jodie RICCOBONO écrivent », « 3 personnes écrivent ».
export function phraseSaisie(noms: string[]): string | null {
  if (noms.length === 0) return null;
  if (noms.length === 1) return `${noms[0]} écrit`;
  if (noms.length === 2) return `${noms[0]} et ${noms[1]} écrivent`;
  return `${noms.length} personnes écrivent`;
}

// Quelqu'un « écrit » tant que sa dernière frappe signalée a moins de 7 secondes ; le navigateur la signale au plus
// toutes les 2,5 secondes pendant qu'on tape.
export const SAISIE_VISIBLE_MS = 7_000;
export const SAISIE_SIGNAL_MS = 2_500;

export type LigneActivite = {
  id: string;
  le: string;
  section: SectionActivite;
  texte: string;
  lien: string | null;
  // Nom du projet, quand la liste mélange plusieurs projets (fil « Général »).
  projet: string | null;
  deMoi: boolean;
};

export type EtatEquipe = {
  moi: string;
  fils: FilEquipe[];
  // Projet en cours de la personne (Bookings, Casting), proposé comme fil de départ.
  projetCourant: string | null;
  // Dernier message non lu écrit par quelqu'un d'autre : c'est lui qui fait se déplier la fenêtre.
  dernier: { cle: string; id: string; auteur: string; texte: string } | null;
  // Demandes à faire confiées à la personne connectée, tous fils confondus.
  rappelsPourMoi: number;
  // Dernière demande que quelqu'un d'autre lui a confiée depuis sa dernière visite de l'onglet Rappels.
  rappelNouveau: { cle: string; id: string; de: string; texte: string } | null;
};

export type MailEquipe = {
  id: string;
  figurant_id: string;
  categorie: string;
  sujet: string | null;
  created_at: string;
  envoye_par: string | null;
  projet_id: string;
};

export type GroupeEnvoi = {
  id: string;
  le: string;
  projetId: string;
  auteurId: string | null;
  categorie: string;
  sujet: string | null;
  figurantIds: string[];
};

// Un envoi à 40 personnes laisse 40 lignes dans l'historique des profils : ici, une seule ligne d'activité. Deux mails
// vont ensemble s'ils ont le même projet, la même personne à l'envoi, la même sorte et le même objet, et se suivent à
// moins de dix minutes (un envoi en plusieurs paquets reste un seul envoi ; le même modèle renvoyé le lendemain, non).
export function grouperEnvois(mails: MailEquipe[], fenetreMs = 10 * 60_000): GroupeEnvoi[] {
  const tries = [...mails].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const groupes: GroupeEnvoi[] = [];
  const enCours = new Map<string, { groupe: GroupeEnvoi; plusAncien: number }>();
  for (const m of tries) {
    const cle = [m.projet_id, m.envoye_par ?? "", m.categorie, m.sujet ?? ""].join("|");
    const t = Date.parse(m.created_at);
    const ouvert = enCours.get(cle);
    if (ouvert && ouvert.plusAncien - t <= fenetreMs) {
      if (!ouvert.groupe.figurantIds.includes(m.figurant_id)) ouvert.groupe.figurantIds.push(m.figurant_id);
      ouvert.plusAncien = t;
      continue;
    }
    const groupe: GroupeEnvoi = {
      id: `envoi-${m.id}`,
      le: m.created_at,
      projetId: m.projet_id,
      auteurId: m.envoye_par,
      categorie: m.categorie,
      sujet: m.sujet,
      figurantIds: [m.figurant_id],
    };
    groupes.push(groupe);
    enCours.set(cle, { groupe, plusAncien: t });
  }
  return groupes;
}

const SORTES: Record<string, string> = {
  convocation: "une convocation",
  booking: "un message de booking",
  covoiturage: "un message de covoiturage",
  essayage: "un message d'essayage",
  casting: "un message de casting",
  hmc: "un message HMC",
  espace_perso: "un message dans l'espace perso",
  non_retenu: "un message « non retenu »",
  libre: "un message",
};

// « Marie KERJEAN a envoyé une convocation « Tournage du 16 » à 32 personnes ».
export function texteEnvoi(g: GroupeEnvoi, auteur: string | null, destinataire: string | null): string {
  const qui = auteur || "Quelqu'un de l'équipe";
  const quoi = SORTES[g.categorie] ?? SORTES.libre;
  const objet = g.sujet?.trim() ? ` « ${g.sujet.trim().slice(0, 80)} »` : "";
  const n = g.figurantIds.length;
  const aQui = n === 1 ? destinataire || "1 personne" : `${n} personnes`;
  return `${qui} a envoyé ${quoi}${objet} à ${aQui}`;
}

// Un message de casting relève du Casting ; convocations, essayages, covoiturage… du Booking.
export const sectionEnvoi = (categorie: string): SectionActivite => (categorie === "casting" ? "casting" : "booking");

// Notifications (ce qui arrive de l'extérieur) : self-tapes et propositions d'agents côté Casting ; candidatures et
// réponses côté Booking ; avis et commentaires des liens partagés selon la page vers laquelle ils mènent.
export function sectionNotification(type: string, lien: string | null): SectionActivite {
  if (type === "casting") return "casting";
  if (type === "candidature" || type === "reponse") return "booking";
  return lien?.startsWith("/casting") || lien?.startsWith("/partage/casting") ? "casting" : "booking";
}

// « X a envoyé sa vidéo » : le lien mène droit à sa carte dans le Casting, y compris pour les notifications déjà
// reçues, qui pointaient vers la page Casting en général.
export function lienNotification(n: { type: string; lien: string | null; figurant_id: string | null; projet_id: string | null }): string | null {
  return n.type === "casting" && n.lien === "/casting" && n.figurant_id
    ? `/casting/aller?profil=${n.figurant_id}${n.projet_id ? `&projet=${n.projet_id}` : ""}`
    : n.lien;
}

// Heure seule pour aujourd'hui, « hier 14h02 », sinon « sam. 5/12 14h02 ».
export function quandCourt(iso: string, maintenant = new Date()): string {
  const d = new Date(iso);
  const paris = (x: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", ...o }).format(x);
  const heure = paris(d, { hour: "2-digit", minute: "2-digit" }).replace(":", "h");
  const jour = (x: Date) => paris(x, { year: "numeric", month: "2-digit", day: "2-digit" });
  if (jour(d) === jour(maintenant)) return heure;
  if (jour(d) === jour(new Date(maintenant.getTime() - 86_400_000))) return `hier ${heure}`;
  return `${paris(d, { weekday: "short", day: "numeric", month: "numeric" })} ${heure}`;
}
