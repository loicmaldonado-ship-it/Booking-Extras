"use server";

import { consumePublicSignupAttempt, MESSAGE_LIMITE_PUBLIQUE } from "@/lib/candidats/rate-limit";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentFigurant } from "@/lib/candidats/session";
import { getSiteOrigin } from "@/lib/partage/data";
import { sendEmail } from "@/lib/email/send";
import { getProjetEmailCredentials } from "@/lib/projets/email";
import { ficheAvecCompteParEmail } from "@/lib/figurants/fiche-compte";
import { ficheSensibleParEmail } from "@/lib/figurants/sensibles";
import { marquerComedienEquipe } from "@/lib/figurants/comedien-equipe";
import { cleEquipeProjet } from "@/lib/bareme/equipe";

// Lien rapide de casting : la personne connectée rejoint le rôle (sa fiche
// casting se crée si besoin) puis arrive sur la page d'envoi des photos /
// vidéos demandées par le rôle.
export async function rejoindreCasting(token: string): Promise<{ error?: string }> {
  const retour = `/casting/rejoindre/${token}`;
  const session = await getCurrentFigurant();
  if (!session) redirect(`/compte/connexion?retour=${encodeURIComponent(retour)}`);

  const supabase = createAdminClient();
  const { data: role } = await supabase
    .from("casting_roles")
    .select("id, projet_id, mode, categorie_cachet, lien_public_actif, date_limite_envoi, projets(owner_id)")
    .eq("public_token", token)
    .maybeSingle<{
      id: string;
      projet_id: string;
      mode: "selftape" | "presentiel";
      categorie_cachet: string;
      lien_public_actif: boolean;
      date_limite_envoi: string | null;
      projets: { owner_id: string | null } | null;
    }>();
  if (!role || !role.lien_public_actif) return { error: "Ce casting n'est plus ouvert." };
  if (role.date_limite_envoi && role.date_limite_envoi < new Date().toISOString().slice(0, 10)) {
    return { error: "La date limite d'envoi est passée." };
  }

  const { data: figurant } = await supabase
    .from("figurants")
    .select("prenom, nom, email, telephone, genre")
    .eq("id", session.id)
    .maybeSingle();
  if (!figurant) return { error: "Compte introuvable." };

  // Rôle « cachet rôle » : la personne reste sur sa fiche, cochée « aussi comédien·ne » (07/12/2026).
  const figurantId = session.id;
  if (role.categorie_cachet === "role") {
    await marquerComedienEquipe(supabase, figurantId, await cleEquipeProjet(supabase, role.projet_id));
  }

  const { data: existante } = await supabase
    .from("casting_entries")
    .select("request_token")
    .eq("role_id", role.id)
    .eq("figurant_id", figurantId)
    .maybeSingle();
  let requestToken = existante?.request_token as string | undefined;
  if (!requestToken) {
    const { data: creee, error } = await supabase
      .from("casting_entries")
      .insert({ projet_id: role.projet_id, role_id: role.id, figurant_id: figurantId, mode: role.mode, origine: "lien" })
      .select("request_token")
      .single();
    if (error || !creee) return { error: "Inscription au casting impossible, réessaie." };
    requestToken = creee.request_token;
  }

  redirect(`/casting/upload/${requestToken}`);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Postuler à un casting SANS compte : identité minimale, puis envoi des
// photos / vidéos. La fiche va dans la base privée de la cheffe du projet
// (pool comédien·nes / casting), jamais dans la Base Profils partagée ; un
// compte reste obligatoire pour postuler aux annonces.
export async function postulerCastingSansCompte(
  token: string,
  _prev: unknown,
  formData: FormData
): Promise<{ error?: string; envoye?: string }> {
  const champ = (k: string) => String(formData.get(k) ?? "").trim();
  const prenom = champ("prenom");
  const nom = champ("nom");
  const email = champ("email").toLowerCase();
  const telephone = champ("telephone");
  const genre = champ("genre") || null;
  if (!prenom || !nom) return { error: "Indique ton prénom et ton nom." };
  if (!EMAIL_RE.test(email)) return { error: "Adresse email invalide." };
  if (telephone.replace(/\D/g, "").length < 8) return { error: "Numéro de téléphone invalide." };
  if (!(await consumePublicSignupAttempt(email))) return { error: MESSAGE_LIMITE_PUBLIQUE };

  const supabase = createAdminClient();
  const { data: role } = await supabase
    .from("casting_roles")
    .select("id, projet_id, mode, categorie_cachet, lien_public_actif, date_limite_envoi, projets(owner_id)")
    .eq("public_token", token)
    .maybeSingle<{
      id: string;
      projet_id: string;
      mode: "selftape" | "presentiel";
      categorie_cachet: string | null;
      lien_public_actif: boolean;
      date_limite_envoi: string | null;
      projets: { owner_id: string | null } | null;
    }>();
  if (!role || !role.lien_public_actif) return { error: "Ce casting n'est plus ouvert." };
  if (role.date_limite_envoi && role.date_limite_envoi < new Date().toISOString().slice(0, 10)) {
    return { error: "La date limite d'envoi est passée." };
  }

  const { data: owner } = role.projets?.owner_id
    ? await supabase.from("profiles").select("id, comedien_pool_id").eq("id", role.projets.owner_id).maybeSingle()
    : { data: null };
  const poolId = owner ? (owner.comedien_pool_id ?? owner.id) : null;

  // Même email déjà dans cette base : la fiche est reprise, mais son lien d'envoi part à cette adresse (voir plus bas).
  let existanteQuery = supabase.from("figurants").select("id, prenom").eq("est_comedien", true)
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"));
  existanteQuery = poolId ? existanteQuery.eq("comedien_pool_id", poolId) : existanteQuery.is("comedien_pool_id", null);
  // A déjà un compte avec cet email : c'est sa fiche qui est reprise, jamais une seconde fiche dans la base
  // privée ; pour un « cachet rôle », elle est notée comédien·ne de l'équipe. Même traitement
  // qu'une fiche existante : le lien part à son adresse.
  const ficheCompte = await ficheAvecCompteParEmail(supabase, email);
  if (ficheCompte && role.categorie_cachet === "role") await marquerComedienEquipe(supabase, ficheCompte.id, poolId);
  const { data: trouvee } = ficheCompte ? { data: ficheCompte } : await existanteQuery.maybeSingle();
  // Profil sensible de l'équipe (son email n'est pas sur sa fiche) : sa fiche est reprise, jamais une seconde fiche
  // qui porterait son contact à la vue de tous.
  const existante = trouvee ?? (await ficheSensibleParEmail(supabase, email, poolId));

  let figurantId: string;
  let ficheExistante = false;
  if (existante) {
    // Audit du 31/10/2026 : connaître l'email et le nom d'un·e comédien·ne ne prouve pas que c'est soi. La page
    // d'envoi (date de naissance, ville, mensurations, envoi de vidéos en son nom) n'est plus ouverte directement :
    // son lien part par email à l'adresse déjà enregistrée, avec la même réponse que l'email soit connu ou non.
    figurantId = existante.id;
    ficheExistante = true;
  } else {
    const { data: creee, error } = await supabase
      .from("figurants")
      .insert({
        prenom,
        nom,
        email,
        telephone,
        genre,
        est_comedien: true,
        comedien_pool_id: poolId,
        confirme: true,
        cree_via_casting: true,
      })
      .select("id")
      .single();
    if (error || !creee) return { error: "Inscription au casting impossible, réessaie." };
    figurantId = creee.id;
  }

  const { data: entree } = await supabase
    .from("casting_entries")
    .select("request_token")
    .eq("role_id", role.id)
    .eq("figurant_id", figurantId)
    .maybeSingle();
  let requestToken = entree?.request_token as string | undefined;
  if (!requestToken) {
    const { data: creee, error } = await supabase
      .from("casting_entries")
      .insert({ projet_id: role.projet_id, role_id: role.id, figurant_id: figurantId, mode: role.mode, origine: "lien" })
      .select("request_token")
      .single();
    if (error || !creee) return { error: "Inscription au casting impossible, réessaie." };
    requestToken = creee.request_token;
  }

  if (ficheExistante) {
    const lien = `${await getSiteOrigin()}/casting/upload/${requestToken}`;
    const { credentials } = await getProjetEmailCredentials(supabase, role.projet_id);
    const envoi = await sendEmail(
      email,
      "Booking Extras — ton lien d'envoi pour le casting",
      [`Bonjour ${existante?.prenom ?? prenom},`, "", "Voici ton lien personnel pour envoyer tes photos et vidéos au casting :", lien, "",
        "Si tu n'es pas à l'origine de cette demande, ignore ce message."].join("\n"),
      credentials,
    );
    if (envoi.error) console.error("[casting sans compte] envoi du lien impossible");
    return { envoye: email };
  }

  redirect(`/casting/upload/${requestToken}`);
}
