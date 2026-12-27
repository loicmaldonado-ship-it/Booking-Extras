// Traduction FR/EN des pages publiques /partage (trombis, fiches
// mensuration, planning essayages, casting réal) — pour les partager avec
// une production anglophone. L'interface staff reste en français partout
// ailleurs ; seules ces pages exposées en lecture seule sont concernées.
export type Lang = "fr" | "en";

export const DEFAULT_LANG: Lang = "fr";

export function parseLang(raw: string | undefined): Lang {
  return raw === "en" ? "en" : "fr";
}

export function localeFor(lang: Lang): "fr-FR" | "en-US" {
  return lang === "en" ? "en-US" : "fr-FR";
}

const DICT = {
  lien_introuvable: { fr: "Lien introuvable", en: "Link not found" },
  lien_invalide: { fr: "Ce lien de partage n'est plus valide.", en: "This share link is no longer valid." },

  // Index documents
  trombis_fiches_journee: {
    fr: "Booking du {date}, avec le trombi et les fiches mensuration à télécharger — lecture seule.",
    en: "Booking for {date}, with head shots and measurement sheets to download — read only.",
  },
  trombis_fiches_par_journee: {
    fr: "Booking par journée, avec le trombi et les fiches mensuration à télécharger — lecture seule.",
    en: "Booking by day, with head shots and measurement sheets to download — read only.",
  },
  trombis: { fr: "Trombis", en: "Head Shot" },
  fiches_mensuration: { fr: "Fiches mensuration", en: "Measurement sheets" },
  aucune_journee: { fr: "Aucune journée pour l'instant.", en: "No day yet." },
  // Personnes confirmées puis annulées, désistées ou retirées : à ne plus contacter.
  ne_viennent_plus: { fr: "Ne viennent plus — ne plus contacter", en: "No longer coming — do not contact" },
  ne_vient_plus: { fr: "Ne vient plus — ne plus contacter", en: "No longer coming — do not contact" },
  ne_tourne_plus: { fr: "Ne tourne plus — ne plus contacter", en: "No longer on the shoot — do not contact" },
  sortie_annulé: { fr: "annulé·e", en: "cancelled" },
  sortie_indisponible: { fr: "désisté·e (indisponible)", en: "withdrew (unavailable)" },
  sortie_a_annuler: { fr: "en cours d'annulation", en: "being cancelled" },
  sortie_a_rebooker: { fr: "à remplacer", en: "to be replaced" },
  sortie_supprimé: { fr: "retiré·e de la journée", en: "removed from the day" },
  le_date: { fr: "le {date}", en: "on {date}" },
  confirme: { fr: "confirmé·e", en: "confirmed" },
  confirmes: { fr: "confirmé·es", en: "confirmed" },
  au_total: { fr: "au total", en: "total" },

  // Trombis / fiches toolbar
  telecharger_pdf: { fr: "Télécharger le PDF", en: "Download PDF" },
  pdf_se_prepare: { fr: "⬇️ Le PDF se prépare, il se télécharge tout seul…", en: "⬇️ Preparing the PDF, it will download by itself…" },
  pdf_telecharge: { fr: "✓ PDF téléchargé", en: "✓ PDF downloaded" },
  // Aperçu du booking (lien Documents ou costume)
  telecharger_trombi: { fr: "⬇️ Télécharger le trombi (PDF)", en: "⬇️ Download the head shots (PDF)" },
  telecharger_fiches_mensu: { fr: "⬇️ Télécharger les fiches mensuration (PDF)", en: "⬇️ Download the measurement sheets (PDF)" },
  voir_trombi: { fr: "🖼️ Voir le trombi", en: "🖼️ View the head shots" },
  voir_fiches: { fr: "📏 Voir les fiches mensuration", en: "📏 View the measurement sheets" },
  // Par catégorie (silhouettes, doublures, figurant·es) et par personne
  telecharger_trombi_court: { fr: "⬇️ Trombi (PDF)", en: "⬇️ Head shots (PDF)" },
  telecharger_fiches_court: { fr: "⬇️ Fiches mensuration (PDF)", en: "⬇️ Measurement sheets (PDF)" },
  telecharger_sa_fiche: { fr: "⬇️ Sa fiche mensuration", en: "⬇️ Measurement sheet" },
  telecharger_cette_fiche: { fr: "⬇️ Télécharger cette fiche seule (PDF)", en: "⬇️ Download this sheet only (PDF)" },
  fiche_de: { fr: "Fiche mensuration de {nom}", en: "Measurement sheet: {nom}" },
  toutes_les_fiches: { fr: "← Toutes les fiches de la journée", en: "← All the sheets of the day" },
  categorie: { fr: "Catégorie", en: "Category" },
  tout: { fr: "Tout", en: "All" },
  personne_categorie: { fr: "Personne dans cette catégorie pour cette journée.", en: "Nobody in this category for this day." },
  journees_tournage: { fr: "Journées de tournage", en: "Shooting days" },
  booking_du_jour: { fr: "Booking du {date}", en: "Booking for {date}" },
  convoque_a: { fr: "Convocation {heure}", en: "Call time {heure}" },
  heure_a_venir: { fr: "Heure de convocation à venir", en: "Call time to come" },
  generation_pdf: { fr: "Génération...", en: "Generating..." },
  imprimer: { fr: "Imprimer / Enregistrer en PDF", en: "Print / Save as PDF" },
  champs_a_afficher: { fr: "Champs à afficher :", en: "Fields to show:" },
  appliquer: { fr: "Appliquer", en: "Apply" },
  champ_fonction: { fr: "Fonction", en: "Role" },
  champ_telephone: { fr: "Téléphone", en: "Phone" },
  champ_email: { fr: "Email", en: "Email" },
  champ_age: { fr: "Âge", en: "Age" },
  champ_ville: { fr: "Ville", en: "City" },
  champ_genre: { fr: "Genre", en: "Gender" },
  champ_pronom: { fr: "Pronom", en: "Pronoun" },
  ans: { fr: "ans", en: "y/o" },
  suite: { fr: "suite", en: "cont." },
  aucun_booking_confirme: { fr: "Aucun booking confirmé pour cette journée.", en: "No confirmed booking for this day." },
  heure_non_renseignee: { fr: "Heure non renseignée", en: "Time not set" },
  cachet_non_assigne: { fr: "Cachet non assigné", en: "Rate not assigned" },
  sans_fonction_assignee: { fr: "Sans fonction assignée", en: "No role assigned" },
  cachet_figurant: { fr: "Figurant", en: "Extra" },
  cachet_silhouette: { fr: "Silhouette", en: "Featured Extra" },
  cachet_silhouette_parlante: { fr: "Silhouette parlante", en: "Speaking Featured Extra" },
  cachet_doublure_simple: { fr: "Doublure simple", en: "Stand In" },
  cachet_doublure_polyvalente: { fr: "Doublure polyvalente", en: "Photo Double" },
  cachet_role: { fr: "Rôle", en: "Role" },

  // Mensuration sheet
  hauteur: { fr: "Hauteur", en: "Height" },
  poids: { fr: "Poids", en: "Weight" },
  veste: { fr: "Veste", en: "Jacket" },
  pantalon: { fr: "Pantalon", en: "Trousers" },
  tour_tete: { fr: "Tour de tête", en: "Head" },
  tour_cou: { fr: "Tour de cou", en: "Neck" },
  tour_poitrine: { fr: "Tour de poitrine", en: "Chest" },
  tour_taille: { fr: "Tour de taille", en: "Waist" },
  tour_hanches: { fr: "Tour de hanches", en: "Hips" },
  jambes_ext: { fr: "Jambes ext.", en: "Outseam" },
  jambes_int: { fr: "Jambes int.", en: "Inseam" },
  pointure: { fr: "Pointure", en: "Shoe size" },
  gant: { fr: "Gant", en: "Glove" },
  carrure: { fr: "Carrure", en: "Shoulder width" },
  cachet: { fr: "Cachet", en: "Rate" },
  convocation: { fr: "Convocation", en: "Call time" },
  costume: { fr: "Costume", en: "Costume" },
  autres_dates_bookees: { fr: "Autres dates bookées :", en: "Other booked dates:" },

  // Letterhead
  real: { fr: "Réal.", en: "Dir." },

  // Casting réal
  clique_profil: {
    fr: "Clique un profil pour voir ses photos et lancer sa vidéo.",
    en: "Click a profile to see photos and play their video.",
  },
  aucun_profil_disponible: { fr: "Aucun profil disponible pour l'instant.", en: "No profile available yet." },
  video: { fr: "vidéo", en: "video" },
  videos: { fr: "vidéos", en: "videos" },
  photo: { fr: "photo", en: "photo" },
  photos: { fr: "photos", en: "photos" },
  valide: { fr: "Validé·e", en: "Approved" },
  onglet_tous: { fr: "Tous", en: "All" },
  partie_role: { fr: "Rôles", en: "Roles" },
  partie_silhouette: { fr: "Silhouettes", en: "Featured Extras" },
  partie_doublure: { fr: "Doublures", en: "Doubles" },
  onglet_aucun: { fr: "Sans onglet", en: "Unsorted" },
  profils_a_valider: { fr: "Profils à valider", en: "Profiles pending approval" },
  roles_a_venir: { fr: "Rôles en cours de casting :", en: "Roles still being cast:" },
  profils_valides: { fr: "Profils validés", en: "Approved profiles" },
  a_valider: { fr: "À valider", en: "Pending approval" },
  en_couple_avec: { fr: "👫 En couple avec", en: "👫 Couple with" },
  photos_de: { fr: "📷 Photos de {nom}", en: "📷 {nom}'s photos" },
  fermer: { fr: "Fermer", en: "Close" },
  profil_precedent: { fr: "Profil précédent", en: "Previous profile" },
  profil_suivant: { fr: "Profil suivant", en: "Next profile" },
  age_ans: { fr: "{n} ans", en: "{n} y.o." },
  tournage_du_au: { fr: "Du {debut} au {fin}", en: "From {debut} to {fin}" },
  mens_taille: { fr: "Taille", en: "Height" },
  mens_poids: { fr: "Poids", en: "Weight" },
  mens_pointure: { fr: "Pointure", en: "Shoe size" },
  mens_veste: { fr: "Veste", en: "Jacket" },
  mens_pantalon: { fr: "Pantalon", en: "Trousers" },
  reponses_titre: { fr: "Réponses", en: "Answers" },
  oui: { fr: "Oui", en: "Yes" },
  non: { fr: "Non", en: "No" },
  mon_avis: { fr: "Mon avis", en: "My opinion" },
  avis_des_autres: { fr: "Avis des autres", en: "Others' opinions" },
  avis_moi: { fr: "Moi", en: "Me" },
  avis_peut_etre: { fr: "Peut-être", en: "Maybe" },
  retirer_avis: { fr: "Toucher à nouveau pour retirer", en: "Tap again to remove" },
  mot_profil: { fr: "Un mot sur ce profil…", en: "A note on this profile…" },
  commentaires_profil: { fr: "Commentaires sur ce profil", en: "Comments on this profile" },
  aucun_commentaire_profil: { fr: "Pas encore de commentaire.", en: "No comment yet." },
  ville_label: { fr: "Ville", en: "City" },
  langues_label: { fr: "Langues", en: "Languages" },
  apercu_avis: { fr: "Aperçu équipe : avis et commentaires désactivés.", en: "Team preview: opinions and comments are disabled." },
  lancer_video: { fr: "Lancer la vidéo", en: "Play video" },
  enchainer: { fr: "Enchaîner les vidéos", en: "Play videos in a row" },
  essai_n: { fr: "Vidéo {n}", en: "Video {n}" },

  // Essayages
  planning_essayages_jour: { fr: "Planning des essayages par jour — lecture seule.", en: "Fitting schedule by day — read only." },
  telecharger_planning: { fr: "Télécharger le planning", en: "Download schedule" },
  telecharger_fiches: { fr: "Télécharger les fiches", en: "Download sheets" },
  aucun_essayage: { fr: "Aucun essayage pour l'instant.", en: "No fitting yet." },
  aucun_essayage_confirme_journee: { fr: "Aucun essayage confirmé pour cette journée.", en: "No confirmed fitting for this day." },
  col_photo: { fr: "Photo", en: "Photo" },
  col_figurant: { fr: "Figurant", en: "Extra" },
  col_fonction: { fr: "Fonction", en: "Role" },
  col_cachet: { fr: "Cachet", en: "Rate" },
  col_costume: { fr: "Costume", en: "Costume" },
  col_dates_tournage: { fr: "Dates de tournage", en: "Shooting dates" },
  col_lieu: { fr: "Lieu", en: "Location" },
  col_statut: { fr: "Statut", en: "Status" },
  col_notes: { fr: "Notes", en: "Notes" },
  creneau: { fr: "Créneau", en: "Slot" },
  statut_confirme: { fr: "confirmé", en: "confirmed" },
  statut_fait: { fr: "fait", en: "done" },
  planning_essayage_titre: { fr: "Planning essayage", en: "Fitting schedule" },
  fiches_mensuration_titre: { fr: "Fiches de mensuration", en: "Measurement sheets" },
  retour_planning: { fr: "← Retour au planning", en: "← Back to schedule" },
  retour_journees: { fr: "← Retour au booking", en: "← Back to the booking" },
  choisir_journee: { fr: "Choisis une journée depuis le planning.", en: "Choose a day from the schedule." },
  date_a_confirmer: { fr: "Date à confirmer", en: "Date to be confirmed" },
} as const;

export type DictKey = keyof typeof DICT;

export function t(lang: Lang, key: DictKey, vars?: Record<string, string>): string {
  let text: string = DICT[key][lang];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, v);
  }
  return text;
}

const STATUT_KEY: Record<string, DictKey> = {
  confirmé: "statut_confirme",
  fait: "statut_fait",
};

export function tStatut(lang: Lang, statut: string): string {
  const key = STATUT_KEY[statut];
  return key ? t(lang, key) : statut;
}

const CACHET_KEY: Record<string, DictKey> = {
  Figurant: "cachet_figurant",
  Silhouette: "cachet_silhouette",
  "Silhouette parlante": "cachet_silhouette_parlante",
  "Doublure simple": "cachet_doublure_simple",
  "Doublure polyvalente": "cachet_doublure_polyvalente",
  Rôle: "cachet_role",
};

// Traduit une valeur de cachet (venant des bookings, pas du dictionnaire
// figé) — retombe sur la valeur brute si elle ne fait pas partie du barème
// standard (donnée libre plutôt qu'un vrai bug d'affichage).
export function tCachet(lang: Lang, cachet: string | null): string | null {
  if (!cachet) return cachet;
  const key = CACHET_KEY[cachet];
  return key ? t(lang, key) : cachet;
}
