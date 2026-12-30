// « ⚠️ Mail revenu » (30/12/2026) : reconnaître l'avis de non-remise qu'une messagerie renvoie (« Mail Delivery
// Subsystem ») et en sortir les adresses qui ne marchent pas. Fichier sans dépendance : lu tel quel par les tests.

export type RaisonRetour = "introuvable" | "pleine" | "refuse";
export type MailRevenu = { le: string; raison: RaisonRetour };

// Les avis de non-remise viennent toujours de ces deux noms, quelle que soit la messagerie.
export function estAvisDeRetour(adresseDe: string): boolean {
  return /^(mailer-daemon|postmaster)@/i.test(adresseDe.trim());
}

function raisonDuCode(code: string): RaisonRetour {
  if (/^[45]\.2\.2$/.test(code)) return "pleine";
  if (/^[45]\.1\./.test(code) || code === "5.2.1") return "introuvable";
  return "refuse";
}

const ADRESSE = /[^\s<>;,"']+@[^\s<>;,"']+/;

// Source brute de l'avis → adresses refusées pour de bon. Un simple retard (« Action: delayed ») ne compte pas : le mail
// peut encore arriver.
export function adressesRevenues(source: string): { email: string; raison: RaisonRetour }[] {
  const texte = source.replace(/\r\n?/g, "\n");
  const trouvees = new Map<string, RaisonRetour>();
  let blocs = 0;
  // Partie normalisée de l'avis : un paragraphe par destinataire (Final-Recipient, Action, Status).
  for (const bloc of texte.split(/\n[ \t]*\n/)) {
    const destinataire = /^final-recipient\s*:\s*(?:[^;\n]*;)?\s*(.+)$/im.exec(bloc)?.[1];
    if (!destinataire) continue;
    blocs += 1;
    if (!/^action\s*:\s*failed\b/im.test(bloc)) continue;
    const email = ADRESSE.exec(destinataire)?.[0]?.toLowerCase();
    if (email) trouvees.set(email, raisonDuCode(/^status\s*:\s*(\d\.\d+\.\d+)/im.exec(bloc)?.[1] ?? ""));
  }
  // Avis sans partie normalisée : Gmail donne au moins les adresses en échec dans un en-tête.
  if (blocs === 0) {
    const entetes = texte.split("\n\n")[0].replace(/\n[ \t]+/g, " ");
    const liste = /^x-failed-recipients\s*:\s*(.+)$/im.exec(entetes)?.[1] ?? "";
    for (const morceau of liste.split(",")) {
      const email = ADRESSE.exec(morceau)?.[0]?.toLowerCase();
      if (email) trouvees.set(email, "refuse");
    }
  }
  return [...trouvees].map(([email, raison]) => ({ email, raison }));
}

const LIBELLES: Record<RaisonRetour, string> = {
  introuvable: "adresse introuvable",
  pleine: "sa boîte est pleine",
  refuse: "sa messagerie l'a refusé",
};

export function phraseMailRevenu(m: MailRevenu): string {
  const jour = new Date(m.le).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit" });
  return `Mail revenu le ${jour} : ${LIBELLES[m.raison]}`;
}
