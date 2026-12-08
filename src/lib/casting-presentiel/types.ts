import type { BookingStatut } from "@/lib/bookings/types";
import type { Genre, PhotoType } from "@/lib/figurants/types";

export type PresentielEntry = {
  id: string;
  statut: BookingStatut;
  notes: string | null;
  creneau_id: string | null;
  figurant_id: string;
  role_id: string | null;
  figurants: {
    prenom: string;
    nom: string;
    telephone: string | null;
    email: string | null;
    genre?: Genre | null;
    agent_nom?: string | null;
    agent_email?: string | null;
    agent_telephone?: string | null;
  } | null;
  casting_roles: { nom: string } | null;
  // Suivi (08/12/2026) : convocation envoyée, réponse (à la main ou lien « Bien reçu »), statut dans le rôle au Casting.
  convocation_envoyee_le?: string | null;
  reponse_recue_le?: string | null;
  reponse_token?: string;
  statutCasting?: string | null;
  // D'où vient le profil (08/12/2026) : son arrivée au Casting (agent, lien du rôle, ajouté·e par…), puis qui l'a mis·e
  // sur la journée.
  created_at?: string | null;
  mis_par?: { prenom: string | null; nom: string | null } | null;
  origineCasting?: string | null;
  misAuPresentiel?: string | null;
  portraitUrl: string | null;
  photos?: { url: string | null; type: PhotoType }[];
};
