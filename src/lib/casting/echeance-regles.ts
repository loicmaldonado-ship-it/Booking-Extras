// Date limite d'envoi, écrite sur la carte repliée d'un rôle (30/12/2026) : « Selftapes avant le 14/01 : il en manque 5 ».
// Fichier sans dépendance : lu tel quel par les tests.

export type ProfilEcheance = {
  recue: boolean;
  // Selftape encore attendue (même règle que le rappel de selftape de la vue globale).
  attendue: boolean;
  // Date repoussée pour cette personne par un rappel.
  datePerso?: string | null;
};

export type Echeance = { texte: string; urgent: boolean };

const jourMois = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const lendemain = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

export function echeanceDuRole(dateLimite: string | null | undefined, profils: ProfilEcheance[], aujourdhui: string): Echeance | null {
  if (!dateLimite) return null;
  const manque = profils.filter((p) => p.attendue && !p.recue);
  const recues = profils.filter((p) => p.recue).length;
  // Rôle vide, ou en présentiel seulement : la date n'a rien à dire.
  if (manque.length === 0 && recues === 0) return null;
  const close = dateLimite < aujourdhui;
  if (manque.length === 0) return { texte: `Selftapes ${close ? "closes depuis" : "avant"} le ${jourMois(dateLimite)} : toutes reçues`, urgent: false };
  const reste = `il en manque ${manque.length}`;
  if (close) {
    const rouverts = manque.filter((p) => p.datePerso && p.datePerso >= aujourdhui).length;
    return {
      texte: `Selftapes closes depuis le ${jourMois(dateLimite)} : ${reste}${rouverts > 0 ? `, dont ${rouverts} avec le lien rouvert` : ""}`,
      urgent: false,
    };
  }
  // Le jour de la date limite, l'envoi est encore ouvert.
  if (dateLimite === aujourdhui) return { texte: `Selftapes, dernier jour aujourd'hui : ${reste}`, urgent: true };
  if (dateLimite === lendemain(aujourdhui)) return { texte: `Selftapes, dernier jour demain : ${reste}`, urgent: true };
  return { texte: `Selftapes avant le ${jourMois(dateLimite)} : ${reste}`, urgent: false };
}
