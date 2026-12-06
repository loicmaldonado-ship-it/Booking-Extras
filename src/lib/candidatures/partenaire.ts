import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeAge } from "@/lib/documents/fields";
import { insertFigurantPhoto } from "@/lib/figurants/photos";
import { validateImageUpload } from "@/lib/media/validate-upload";
import { GENRES } from "@/lib/figurants/types";

// Candidature « à deux » (profil couple) : la personne qui postule saisit aussi son ou sa partenaire. Une seule
// candidature, deux fiches : celle du ou de la partenaire est créée (sans compte : elle reçoit le lien « Crée ton
// compte »), ou reprise TELLE QUELLE si son email est déjà connu — jamais modifiée depuis ce formulaire public.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHOTOS_PARTENAIRE = [
  { champ: "partenaire_photo_portrait", type: "portrait" as const, label: "Portrait" },
  { champ: "partenaire_photo_pied", type: "pied" as const, label: "En pied" },
];

export type PartenaireSaisi = {
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  date_naissance: string;
  genre: string;
  taille_cm: number | null;
  adresse: string;
  code_postal: string;
  ville: string;
};

const champ = (fd: FormData, k: string, max = 120) => String(fd.get(k) ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// Lecture + vérification des champs (avant toute écriture).
export async function lirePartenaire(
  formData: FormData,
  emailCandidat: string
): Promise<{ partenaire: PartenaireSaisi } | { error: string }> {
  const p: PartenaireSaisi = {
    prenom: champ(formData, "partenaire_prenom", 60),
    nom: champ(formData, "partenaire_nom", 60),
    email: champ(formData, "partenaire_email", 254).toLowerCase(),
    telephone: champ(formData, "partenaire_telephone", 30),
    date_naissance: champ(formData, "partenaire_date_naissance", 10),
    genre: champ(formData, "partenaire_genre", 20),
    taille_cm: Number(champ(formData, "partenaire_taille_cm", 4)) || null,
    adresse: champ(formData, "partenaire_adresse", 200),
    code_postal: champ(formData, "partenaire_code_postal", 10),
    ville: champ(formData, "partenaire_ville", 80),
  };
  if (!p.prenom || !p.nom || !p.email || !p.telephone || !p.date_naissance || !p.genre) {
    return { error: "Complète les infos de ton ou ta partenaire (prénom, nom, email, téléphone, date de naissance, genre)." };
  }
  // Adresse obligatoire (demande de Loïc, 06/12/2026 : une partenaire sans ville, impossible à caser au covoiturage).
  if (!p.adresse || !p.code_postal || !p.ville) {
    return { error: "Complète l'adresse de ton ou ta partenaire (rue, code postal et ville)." };
  }
  if (!EMAIL_RE.test(p.email)) return { error: "L'email de ton ou ta partenaire n'est pas valide." };
  if (p.email === emailCandidat.trim().toLowerCase()) {
    return { error: "Ton ou ta partenaire doit avoir sa propre adresse email (chacun·e a son compte)." };
  }
  if (!(GENRES as string[]).includes(p.genre)) return { error: "Genre du ou de la partenaire invalide." };
  if (p.taille_cm !== null && (p.taille_cm < 50 || p.taille_cm > 250)) return { error: "Taille du ou de la partenaire invalide." };
  const age = computeAge(p.date_naissance);
  if (age === null || age > 120) return { error: "Date de naissance du ou de la partenaire invalide." };
  if (age < 18) return { error: "Ton ou ta partenaire doit être majeur·e. Pour un·e mineur·e, contacte le casting." };
  for (const { champ: nom, label } of PHOTOS_PARTENAIRE) {
    const f = formData.get(nom);
    if (!(f instanceof File) || f.size === 0) return { error: `Ajoute la photo de ton ou ta partenaire : ${label}.` };
    const v = await validateImageUpload(f);
    if (v.error) return { error: v.error };
  }
  return { partenaire: p };
}

// Fiche du ou de la partenaire : reprise par email (fiches comédien·nes exclues), sinon créée. `creee` : à supprimer si
// la suite échoue. Une fiche reprise n'est jamais modifiée, sauf pour remplir son adresse si elle est VIDE (rue, code
// postal, ville) : rien de ce qui y est déjà n'est écrasé depuis ce formulaire public.
export async function ficheDuPartenaire(
  p: PartenaireSaisi,
  candidatId: string
): Promise<{ id: string; creee: boolean } | { error: string }> {
  const supabase = createAdminClient();
  const { data: existante, error: lectureError } = await supabase
    .from("figurants")
    .select("id, adresse, code_postal, ville")
    .ilike("email", p.email.replace(/[\\%_]/g, "\\$&"))
    .eq("est_comedien", false)
    .limit(1)
    .maybeSingle();
  if (lectureError) return { error: "Impossible de vérifier la fiche de ton ou ta partenaire. Réessaie." };
  if (existante) {
    if (existante.id === candidatId) return { error: "Ton ou ta partenaire doit avoir sa propre adresse email." };
    const aCompleter = {
      ...(existante.adresse ? {} : { adresse: p.adresse }),
      ...(existante.code_postal ? {} : { code_postal: p.code_postal }),
      ...(existante.ville ? {} : { ville: p.ville }),
    };
    if (Object.keys(aCompleter).length > 0) {
      // Échec sans gravité : la candidature passe, l'équipe complètera la fiche.
      const { error: majError } = await supabase.from("figurants").update(aCompleter).eq("id", existante.id);
      if (majError) console.error("[ficheDuPartenaire] adresse", majError.message);
    }
    return { id: existante.id, creee: false };
  }
  const { data: creee, error } = await supabase
    .from("figurants")
    .insert({
      prenom: p.prenom,
      nom: p.nom,
      email: p.email,
      telephone: p.telephone,
      date_naissance: p.date_naissance,
      genre: p.genre,
      taille_cm: p.taille_cm,
      adresse: p.adresse,
      code_postal: p.code_postal,
      ville: p.ville,
      confirme: false,
      acces_compte: false,
      temporaire: false,
    })
    .select("id")
    .single();
  if (error || !creee) {
    if (error?.code === "23505") return { error: "L'email de ton ou ta partenaire est déjà utilisé par une autre fiche. Contacte le casting." };
    return { error: "La fiche de ton ou ta partenaire n'a pas pu être créée. Réessaie." };
  }
  return { id: creee.id, creee: true };
}

// Photos du ou de la partenaire : sur SA fiche (pas dans les photos de la candidature, qui sont celles de la personne
// qui postule). Pour une fiche créée ici, ou une fiche existante qui n'a encore AUCUNE photo (sinon elle garde les siennes).
export async function photosDuPartenaire(figurantId: string, formData: FormData): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  for (const { champ: nom, type } of PHOTOS_PARTENAIRE) {
    const f = formData.get(nom);
    if (!(f instanceof File) || f.size === 0) continue;
    const res = await insertFigurantPhoto(supabase, figurantId, type, f);
    if (res.error) return { error: `Une photo de ton ou ta partenaire n'a pas pu être enregistrée (${res.error}). Réessaie.` };
  }
  return {};
}
