// Fabrication des cartes de contact (.vcf, vCard 3.0) : partagée par l'export des bookings d'une journée et celui
// des profils d'un casting. Une carte n'est créée que s'il y a de quoi joindre la personne.

// Échappe , ; \ et les retours à la ligne comme l'exige la RFC 6350 — sinon une virgule dans un nom
// (« Dupont, Jean ») casserait la lecture côté Contacts, Google, etc.
export function vcardEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\;").replace(/\r\n|\r|\n/g, "\\n");
}

export type ContactVcard = {
  prenom: string;
  nom: string;
  telephone?: string | null;
  email?: string | null;
  organisation?: string | null;
  note?: string | null;
};

// null si la personne n'a ni téléphone ni email : une carte vide n'aurait aucune utilité dans un carnet d'adresses.
export function construireVcard(c: ContactVcard): string | null {
  if (!c.telephone && !c.email) return null;
  const lignes = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${vcardEscape(c.nom)};${vcardEscape(c.prenom)};;;`,
    `FN:${vcardEscape(c.prenom)} ${vcardEscape(c.nom)}`,
    c.organisation ? `ORG:${vcardEscape(c.organisation)}` : null,
    c.telephone ? `TEL;TYPE=CELL:${vcardEscape(c.telephone)}` : null,
    c.email ? `EMAIL:${vcardEscape(c.email)}` : null,
    c.note ? `NOTE:${vcardEscape(c.note)}` : null,
    "END:VCARD",
  ].filter((l): l is string => !!l);
  return lignes.join("\r\n");
}

// Plusieurs cartes bout à bout, terminées par un retour à la ligne (vide si aucune carte).
export function assemblerVcf(cartes: string[]): string {
  return cartes.join("\r\n") + (cartes.length > 0 ? "\r\n" : "");
}
