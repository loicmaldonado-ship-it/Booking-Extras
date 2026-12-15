import type { CastingRole } from "./types";

// Modèles par défaut des messages casting — écrits avec des tokens
// littéraux ({prenom}, {lien}...) pour être affichés puis modifiés dans le
// composeur avant l'envoi manuel, pas interpolés côté serveur à la volée.
// La signature apparaît toujours en dernier, après le corps du message —
// jamais une formule générique du style "L'équipe casting", pour que le
// figurant sache qui lui écrit réellement. {signature} se résout côté
// composeur (voir getProjetSignatureOrOwnerName) sur la signature calibrée
// du projet, ou à défaut le nom de la cheffe propriétaire.
function withSignature(body: string): string {
  if (body.includes("{signature}")) return body;
  return `${body}\n\n{signature}`;
}

export function defaultCastingInviteMessage(
  role: Pick<
    CastingRole,
    "nom" | "date_tournage" | "date_limite_envoi" | "nb_videos" | "photo_labels" | "demande_bande_demo" | "message_corps"
  >
): string {
  if (role.message_corps) return withSignature(role.message_corps);

  const besoin: string[] = [];
  if (role.nb_videos > 0) besoin.push(`${role.nb_videos} vidéo${role.nb_videos > 1 ? "s" : ""} de présentation`);
  if (role.photo_labels.length > 0) {
    besoin.push(`${role.photo_labels.length} photo${role.photo_labels.length > 1 ? "s" : ""} (${role.photo_labels.join(", ")})`);
  }
  if (role.demande_bande_demo) besoin.push("un lien vers votre bande démo");

  return withSignature(
    [
      "Bonjour {prenom},",
      "",
      `L'équipe de casting du projet « {projet} » vous propose pour le rôle « {role} »` +
        (role.date_tournage ? " (tournage {date})" : "") +
        ".",
      "",
      besoin.length > 0 ? `Merci de nous envoyer, via ce lien : ${besoin.join(", ")}.` : "Merci de tout envoyer via ce lien : {lien}",
      ...(besoin.length > 0 ? ["", "{lien}"] : []),
      ...(role.date_limite_envoi ? ["", "Merci de nous répondre avant le {deadline}."] : []),
      "",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
    ].join("\n")
  );
}

// Passage à remplacer à la main dans le message de relance : tant qu'il reste, l'envoi est bloqué (jamais de crochets
// envoyés par erreur aux personnes).
export const MARQUE_A_REMPLIR = "[À REMPLACER : tes nouvelles indications]";

// Relance d'un casting avec de nouvelles indications, lien de dépôt inclus : même lien que l'invitation (le profil dont
// l'envoi a été rouvert n'a rien de plus à faire que de le rouvrir).
export function defaultCastingRelanceMessage(role: Pick<CastingRole, "nom" | "date_limite_envoi">): string {
  return withSignature(
    [
      "Bonjour {prenom},",
      "",
      "Nous revenons vers vous pour le rôle « {role} » du projet « {projet} », avec de nouvelles indications :",
      "",
      MARQUE_A_REMPLIR,
      "",
      "Merci de nous (re)envoyer votre selftape via ce lien :",
      "{lien}",
      ...(role.date_limite_envoi ? ["", "Merci de nous répondre avant le {deadline}."] : []),
    ].join("\n")
  );
}

// Rappel de selftape (16/12/2026, vue globale du Casting) : à qui n'a encore rien envoyé, avec SON lien de dépôt. Le
// lien est rouvert pour la personne jusqu'à la date choisie dans la fenêtre du rappel ({deadline}), même si la date
// du rôle est passée.
export function defaultCastingRappelMessage(avecDate: boolean): string {
  return withSignature(
    [
      "Bonjour {prenom},",
      "",
      "Petit rappel pour le rôle « {role} » du projet « {projet} » : nous n'avons pas encore reçu votre selftape.",
      "",
      "Vous pouvez toujours nous l'envoyer via ce lien :",
      "{lien}",
      ...(avecDate ? ["", "Le lien reste ouvert jusqu'au {deadline} inclus."] : []),
    ].join("\n")
  );
}

// Convocation présentiel — {lieu} et {horaire} sont remplis automatiquement
// par profil (lieu + créneau de sa journée de casting présentiel), voir
// CastingRoleSection.
export function defaultCastingPresentielMessage(): string {
  return withSignature(
    [
      "Bonjour {prenom},",
      "",
      "Ton rendez-vous de casting pour le rôle « {role} » sur « {projet} » est confirmé :",
      "{horaire}",
      "{lieu}",
      "",
      "Merci de te présenter à l'heure indiquée.",
    ].join("\n")
  );
}
