import { createAdminClient } from "@/lib/supabase/admin";
import { projetNomPublic } from "@/lib/projets/types";
import type { JourneeAgenda } from "./agenda-regles";

// Qui ne vient plus n'a rien à mettre dans son agenda.
const SORTIS = new Set(["indisponible", "a_annuler", "annulé", "a_rebooker"]);

// La journée de tournage liée à un message suivi (lien personnel /recu/<jeton>), telle qu'elle est aujourd'hui dans
// le booking : si la date ou l'heure a changé depuis l'envoi, l'agenda prend la nouvelle. null = pas de journée à
// proposer (message sans booking, personne qui ne vient plus, journée passée).
export async function journeePourAgenda(token: string): Promise<Omit<JourneeAgenda, "maintenant"> | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const supabase = createAdminClient();
  const { data: ligne } = await supabase
    .from("envoi_destinataires")
    .select("booking_id, bookings(id, date, heure_convocation, fonction, statut, projet_id, projets(nom, confidentiel, nom_code, lieu))")
    .eq("token", token)
    .maybeSingle<{
      booking_id: string | null;
      bookings: {
        id: string;
        date: string;
        heure_convocation: string | null;
        fonction: string | null;
        statut: string;
        projet_id: string;
        projets: { nom: string; confidentiel: boolean; nom_code: string | null; lieu: string | null } | null;
      } | null;
    }>();
  const b = ligne?.bookings;
  if (!b || SORTIS.has(b.statut)) return null;
  if (b.date < new Date().toISOString().slice(0, 10)) return null;
  const { data: journee } = await supabase.from("journees").select("lieu").eq("projet_id", b.projet_id).eq("date", b.date).maybeSingle<{ lieu: string | null }>();
  const heure = b.heure_convocation ? b.heure_convocation.slice(0, 5).replace(":", "h") : null;
  return {
    uid: `booking-${b.id}`,
    date: b.date,
    heure: b.heure_convocation,
    titre: `Tournage — ${projetNomPublic(b.projets, "Tournage")}`,
    lieu: journee?.lieu?.trim() || b.projets?.lieu?.trim() || null,
    description: [
      heure ? `Convocation à ${heure} précises.` : "Heure de convocation à confirmer.",
      b.fonction ? `Fonction : ${b.fonction}.` : null,
      "Tous les détails sont dans ton message de convocation.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
