import "server-only";
import { getCurrentProfile, type CurrentProfile } from "@/lib/auth/session";
import { equipesModeles } from "@/lib/templates/equipe";

// Équipe(s) dont la personne connectée voit le répertoire des agents (même règle que les modèles de messages) :
// `lecture` pour chercher et lister, `ecriture` pour ranger un nouvel agent. Vide / null sans équipe : rien.
export async function equipeAgents(profile?: CurrentProfile | null): Promise<{
  profile: CurrentProfile | null;
  lecture: string[];
  ecriture: string | null;
}> {
  const p = profile === undefined ? await getCurrentProfile() : profile;
  const { lecture, ecriture } = await equipesModeles(p);
  return { profile: p, lecture, ecriture };
}
