"use server";

import { revalidatePath } from "next/cache";
import { formatPrenom } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { getSiteOrigin } from "@/lib/partage/data";
import { sendEmail } from "@/lib/email/send";
import { aCreeSonCompte } from "@/lib/candidats/mot-de-passe";
import { boiteSysteme, envoyerInvitationCompte } from "@/lib/candidats/invitation";
import { todayInParis } from "@/lib/minors/model";
import {
  DELAI_ENTRE_DEMANDES_JOURS,
  demandeRecente,
  mailDemandePhotos,
  photosAnciennes,
  phraseDemandePhotos,
  type EtatPhotos,
} from "@/lib/figurants/photos-fraicheur-regles";

// Photos à rafraîchir (30/12/2026) : « 📷 Demander de nouvelles photos » depuis la fiche d'un profil. Un mail (adresse
// de support du site), une trace dans son historique, et la date de la demande gardée pour écrire ensuite sur la fiche
// si les photos ont été refaites. Jamais deux demandes en moins de 30 jours.
export async function demanderNouvellesPhotos(figurantId: string): Promise<{ error?: string; message?: string }> {
  const acteur = await getCurrentProfile();
  if (!acteur) return { error: "Non autorisé." };
  if (!/^[0-9a-f-]{36}$/i.test(figurantId)) return { error: "Profil introuvable." };

  const supabase = createAdminClient();
  const [{ data: fiche, error }, { data: etat }] = await Promise.all([
    supabase.from("figurants").select("id, prenom, email, est_comedien").eq("id", figurantId).maybeSingle(),
    supabase
      .from("figurant_photos_etat")
      .select("photos_maj_le, photos_demandees_le, refaites")
      .eq("figurant_id", figurantId)
      .maybeSingle<EtatPhotos>(),
  ]);
  if (error) return { error: "Impossible de lire la fiche. Réessaie." };
  if (!fiche) return { error: "Profil introuvable." };
  if (fiche.est_comedien) return { error: "Fiche « Rôle » : demande les photos à son agent." };
  if (!fiche.email) return { error: "Pas d'email sur cette fiche." };
  const aujourdhui = todayInParis();
  if (demandeRecente(etat ?? null, aujourdhui)) return { error: `Déjà demandé il y a moins de ${DELAI_ENTRE_DEMANDES_JOURS} jours.` };

  const anciennes = photosAnciennes(etat ?? null, aujourdhui);
  let parti = false;
  try {
    if (await aCreeSonCompte(fiche.id)) {
      const { sujet, corps } = mailDemandePhotos(formatPrenom(fiche.prenom), `${await getSiteOrigin()}/compte/connexion`, anciennes, true);
      parti = !(await sendEmail(fiche.email, sujet, corps, boiteSysteme())).error;
    } else {
      // Pas encore de compte : le lien « Crée ton compte » (30 jours), avec la demande de photos en première phrase.
      const res = await envoyerInvitationCompte(fiche.id, null, null, { intro: phraseDemandePhotos(anciennes) });
      parti = res === "envoyee" || res === "deja_envoyee";
    }
  } catch {
    parti = false;
  }
  if (!parti) return { error: "Le mail n'est pas parti. Réessaie dans un moment." };

  await supabase.from("figurant_photos_etat").upsert({ figurant_id: fiche.id, photos_demandees_le: aujourdhui }, { onConflict: "figurant_id" });
  await supabase.from("figurant_messages").insert({
    figurant_id: fiche.id,
    projet_id: null,
    sender: "staff",
    envoye_par: acteur.id,
    corps: "Demande de nouvelles photos envoyée.",
    categorie: "espace_perso",
  });
  revalidatePath(`/figurants/${fiche.id}`);
  return { message: "Demande envoyée. Quand la personne ajoutera une photo, sa fiche écrira « ✨ Photos refaites le… »." };
}
