// Répondre à un mail reçu « comme depuis la messagerie » (18/12/2026, Loïc) : la réponse écrite sur le site part
// rattachée au mail de la personne (même conversation chez elle et dans la boîte du projet), avec son message recopié
// dessous. Fichier sans dépendance : lu tel quel par les tests.

// Identifiant d'un mail tel que la relève le garde (« <abc@mail.gmail.com> »). La relève met autre chose quand le mail
// n'en avait pas : dans ce cas on ne peut pas s'y rattacher. Rien d'autre qu'un identifiant bien formé ne doit finir
// dans un en-tête de mail.
export function identifiantMailValide(id: string | null | undefined): id is string {
  return typeof id === "string" && id.length <= 500 && /^<[^<>\s@]+@[^<>\s@]+>$/.test(id);
}

// « Re: » devant l'objet du mail reçu, sauf s'il y est déjà : une messagerie ne range deux mails dans la même
// conversation que si l'objet est le même.
export function sujetDeReponse(sujetRecu: string | null | undefined, defaut: string): string {
  const sujet = (sujetRecu ?? "").replace(/[\r\n]+/g, " ").trim();
  if (!sujet) return defaut;
  return /^re\s*:/i.test(sujet) ? sujet : `Re: ${sujet}`;
}

// Le message auquel on répond, recopié sous la réponse comme le fait une messagerie.
export function citationMail(corps: string, auteur: string, recuLe: string): string {
  const quand = new Date(recuLe);
  const date = quand.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" });
  const heure = quand.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });
  // Les notes du site (autre adresse, expéditeur non vérifié) ne font pas partie de son message.
  const texte = corps.replace(/\r\n?/g, "\n").replace(/^(?:(?:ℹ Réponse envoyée depuis une autre adresse : [^\n]*|⚠️ Expéditeur non vérifié :[^\n]*)\n*)+/, "");
  const lignes = (texte.trim() || corps.trim()).slice(0, 4000).split("\n");
  return `Le ${date} à ${heure}, ${auteur.trim() || "tu"} a écrit :\n${lignes.map((l) => (l ? `> ${l}` : ">")).join("\n")}`;
}

// Réponse arrivée d'une autre adresse que celle de la fiche (rattachée parce qu'elle répond à un mail du site).
export function noteAutreAdresse(adresse: string): string {
  return `ℹ Réponse envoyée depuis une autre adresse : ${adresse}`;
}
