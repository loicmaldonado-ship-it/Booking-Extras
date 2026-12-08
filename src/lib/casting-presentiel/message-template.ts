// Message de convocation présentiel — {lieu}, {horaire} et {role} sont
// remplis automatiquement par profil (voir PresentielJourneeTable), pas
// besoin de les saisir à la main comme pour une invitation selftape
// classique. Signature en dernier, après le corps du message.
export function defaultPresentielConvocationMessage(): string {
  return (
    "Bonjour {prenom},\n\n" +
    "Ton rendez-vous de casting pour le rôle « {role} » sur « {projet} » est confirmé :\n" +
    "{horaire}\n" +
    "{lieu}\n\n" +
    "Merci de te présenter à l'heure indiquée.\n\n" +
    "{signature}"
  );
}

// Lien « 👍 Bien reçu » de la convocation : juste avant la signature (toujours en dernier), sinon à la fin.
export function avecLienBienRecu(message: string, lien: string): string {
  const ligne = `👍 Merci de confirmer la bonne réception en un clic : ${lien}`;
  return message.includes("{signature}") ? message.replace("{signature}", `${ligne}\n\n{signature}`) : `${message}\n\n${ligne}`;
}
