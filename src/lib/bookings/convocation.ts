function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatDateFr(date: string) {
  const d = new Date(`${date}T00:00:00`);
  const weekday = capitalize(d.toLocaleDateString("fr-FR", { weekday: "long" }));
  const month = capitalize(d.toLocaleDateString("fr-FR", { month: "long" }));
  return `${weekday} ${d.getDate()} ${month}`;
}

// « 07H30 » : l'heure telle que l'écrit la convocation (aussi la variable {heure} des messages).
export function formatHeure(heure: string) {
  const [h, m] = heure.slice(0, 5).split(":");
  return `${h}H${m}`;
}

export function mailtoHref(email: string, subject: string, body: string) {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function openMailto(href: string) {
  window.location.href = href;
}

// Templates use literal tokens so a single draft can be filled in per
// recipient (one at a time for a single row, or one substitution per send
// for a bulk selection).
export function substitutePrenom(text: string, prenom: string) {
  return text.replaceAll("{prenom}", prenom);
}

export type MessageTokenKey =
  | "prenom"
  | "projet"
  | "date"
  | "lieu"
  | "cachet"
  | "fonction"
  | "signature"
  | "role"
  | "lien"
  | "horaire"
  // Heure de convocation de la personne ce jour-là (« 07H30 »), vide tant qu'elle n'est pas donnée.
  | "heure"
  | "deadline";

export function substituteTokens(text: string, tokens: Partial<Record<MessageTokenKey, string>>) {
  let result = text;
  for (const [key, value] of Object.entries(tokens)) {
    if (value !== undefined) result = result.replaceAll(`{${key}}`, value);
  }
  return result;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Comme substituteTokens, mais produit du HTML — les valeurs des tokens
// listés dans bold/italic ressortent en gras/italique dans le mail
// effectivement envoyé (le texte source dans le composeur reste du texte
// brut avec les mêmes tokens littéraux, rien ne change côté saisie).
export function substituteTokensHtml(
  text: string,
  tokens: Partial<Record<MessageTokenKey, string>>,
  emphasis: { bold?: MessageTokenKey[]; italic?: MessageTokenKey[] } = {}
): string {
  let result = escapeHtml(text);
  for (const [key, value] of Object.entries(tokens)) {
    if (value === undefined) continue;
    let htmlValue = escapeHtml(value);
    if (emphasis.bold?.includes(key as MessageTokenKey)) htmlValue = `<strong>${htmlValue}</strong>`;
    if (emphasis.italic?.includes(key as MessageTokenKey)) htmlValue = `<em>${htmlValue}</em>`;
    result = result.replaceAll(`{${key}}`, htmlValue);
  }
  // Bloc pleine largeur, jamais juste du texte + <br> à plat : sans ça,
  // Gmail peut positionner l'aperçu de pièce jointe à côté de la dernière
  // ligne au lieu d'en dessous (le corps n'occupant pas toute la largeur
  // disponible). Les deux <br> finaux forcent un peu d'espace après le
  // texte, avant que la pièce jointe ne s'affiche.
  return `<div style="display:block;width:100%">${result.replace(/\n/g, "<br>")}<br><br></div>`;
}

// Dernier filet de sécurité si un appelant oublie de résoudre la signature
// en amont (voir getProjetSignatureOrOwnerName) — jamais une identité en
// dur : ça signerait au nom de la mauvaise cheffe sur les projets qui ne
// sont pas les siens.
export const DEFAULT_SIGNATURE = "";

// Valeurs par défaut des blocs calibrables de la convocation (Précisions,
// HMC, Commentaires) — reprennent le texte historique tel quel, pour que les
// journées qui n'ont rien personnalisé gardent exactement le même message.
export const DEFAULT_CONVOCATION_PRECISIONS = [
  "Rdv directement sur le décor !",
  "",
  "Sur place vous pourrez contacter : [à compléter]",
].join("\n");

export const DEFAULT_CONVOCATION_HMC = [
  "Merci de prendre les tenues vues avec l'équipe costume.",
  "",
  "Merci de venir bien coiffé·es, barbe rasée à blanc ou bien taillée, maquillage de jour élégant.",
].join("\n");

export const DEFAULT_CONVOCATION_COMMENTAIRES =
  "Nous avons à cœur de faire attention à la bienveillance entre les figurant·es, comédien·nes et les membres " +
  "de l'équipe technique. Si vous êtes victime ou témoin d'un comportement déplacé de la part d'une " +
  "personne sur le tournage, merci de nous en faire part.";

export type ConvocationSettings = {
  precisions?: string | null;
  hmc?: string | null;
  accessoires?: string | null;
  commentaires?: string | null;
};

export function buildConvocationMailto(params: {
  figurantPrenom: string;
  figurantEmail: string;
  date: string;
  heureConvocation: string | null;
  fonction: string | null;
  lieu: string | null;
  projetNom: string;
  confidentiel: boolean;
  nomCode?: string | null;
  signature: string | null;
  covoiturageInfo?: string | null;
  numeroCostume?: string | null;
  convocationSettings?: ConvocationSettings | null;
}) {
  const {
    figurantPrenom,
    figurantEmail,
    date,
    heureConvocation,
    fonction,
    lieu,
    projetNom,
    confidentiel,
    nomCode,
    signature,
    covoiturageInfo,
    numeroCostume,
    convocationSettings,
  } = params;

  const tournage = confidentiel
    ? nomCode
      ? `le tournage sur '${nomCode}'`
      : "notre tournage"
    : `le tournage sur '${projetNom}'`;
  const heure = heureConvocation ? `${formatHeure(heureConvocation)} précises` : "une heure à confirmer";

  const precisions = convocationSettings?.precisions?.trim() || DEFAULT_CONVOCATION_PRECISIONS;
  const hmc = convocationSettings?.hmc?.trim() || DEFAULT_CONVOCATION_HMC;
  const accessoires = convocationSettings?.accessoires?.trim();
  const commentaires = convocationSettings?.commentaires?.trim() || DEFAULT_CONVOCATION_COMMENTAIRES;

  const lines = [
    `Bonjour ${figurantPrenom},`,
    `la convocation pour ${tournage} le ${formatDateFr(date)} est à ${heure}`,
    "à l'adresse suivante :",
    lieu ?? "à confirmer",
    "",
    precisions,
    "",
    hmc,
    "",
    ...(accessoires ? [`Accessoires : ${accessoires}`, ""] : []),
    `Pour rappel votre fonction est : ${fonction ?? "à confirmer"}`,
    "",
    ...(numeroCostume ? [`Votre numéro de costume : ${numeroCostume}`, ""] : []),
    ...(covoiturageInfo ? [covoiturageInfo, ""] : []),
    commentaires,
    "",
    "MERCI D'ACCUSER RÉCEPTION AVEC VOTRE NOM PRÉNOM.",
    "À bientôt.",
    "",
    signature?.trim() || DEFAULT_SIGNATURE,
  ];

  const subject = confidentiel
    ? `Convocation tournage – ${date}`
    : `Convocation ${projetNom} – ${date}`;
  const body = lines.join("\n");

  return { href: mailtoHref(figurantEmail, subject, body), subject, body };
}
