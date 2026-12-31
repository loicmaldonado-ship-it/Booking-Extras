import { redirect } from "next/navigation";
import { ouvertureEquipe } from "@/lib/push/equipe-regles";

// Arrivée depuis une notification du téléphone : tableau de bord avec la cloche dépliée, ou la fenêtre d'équipe sur le
// bon fil. Page protégée (contrairement à « / », publique) : session expirée, on passe par la connexion et on y revient.
export default async function NotifsPage({ searchParams }: { searchParams: Promise<{ equipe?: string | string[] }> }) {
  const equipe = ouvertureEquipe((await searchParams).equipe);
  redirect(equipe ? `/?equipe=${equipe}` : "/?notifs=1");
}
