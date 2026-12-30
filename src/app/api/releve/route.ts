import { NextResponse, type NextRequest } from "next/server";
import { getNotificationsPanel } from "@/lib/notifications/actions";
import { fetchMyTeamPresence } from "@/lib/auth/team-presence-actions";
import { activiteNouvelle, etatEquipe, lireActivite, lireFil, lireRappels, reagirMessage, signalerSaisie } from "@/lib/equipe-fil/actions";
import { releverReponsesAuto } from "@/lib/bookings/inbox-actions";
import { lirePointage } from "@/lib/bookings/pointage-actions";
import { etatReleveTextos } from "@/lib/textos/actions";
import type { SectionActivite } from "@/lib/equipe-fil/activite";

// Relevés automatiques de la page (cloche, présence de l'équipe, fenêtre d'équipe) — vitesse, 12/12/2026.
// Ils passaient par des actions serveur, que Next exécute une seule à la fois : un clic qui enregistre (statut, tri,
// envoi…) attendait la fin du relevé en cours. Par cette adresse, ils ne prennent plus la place des enregistrements.
// Le contrôle d'entrée (middleware) vérifie la session avant d'arriver ici, et chaque lecture revérifie le compte.
const SANS_CACHE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const quoi = request.nextUrl.searchParams.get("quoi");
  if (quoi === "cloche") {
    const { rangement, unreadCount } = await getNotificationsPanel();
    return NextResponse.json({ rangement, unreadCount }, { headers: SANS_CACHE });
  }
  if (quoi === "presence") return NextResponse.json(await fetchMyTeamPresence(), { headers: SANS_CACHE });
  // Repère « nouveau » du bouton 🕘 Activité : la lecture vérifie elle-même le fil et la section demandés.
  if (quoi === "activite") {
    const params = request.nextUrl.searchParams;
    const nouveau = await activiteNouvelle(params.get("projet") ?? "", (params.get("section") ?? "") as SectionActivite);
    return NextResponse.json({ nouveau }, { headers: SANS_CACHE });
  }
  // « ✅ Pointage » d'une journée (fin de l'onglet Documents) : la lecture vérifie elle-même le compte et le projet.
  if (quoi === "pointage") {
    const params = request.nextUrl.searchParams;
    return NextResponse.json(await lirePointage(params.get("projet") ?? "", params.get("date") ?? ""), { headers: SANS_CACHE });
  }
  // « 📱 Relever les textos » : où en est la demande faite au relais Mac de la personne connectée.
  if (quoi === "textos") return NextResponse.json(await etatReleveTextos(), { headers: SANS_CACHE });
  return NextResponse.json({ error: "Relevé inconnu." }, { status: 400, headers: SANS_CACHE });
}

// Fenêtre d'équipe. Dépliée, ce qu'elle montre est relu (et donc marqué comme vu) AVANT de compter les nouveautés :
// en POST, parce que cette lecture écrit.
export async function POST(request: NextRequest) {
  const origine = request.headers.get("origin");
  if (origine && origine !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Requête refusée." }, { status: 403, headers: SANS_CACHE });
  }
  const corps = (await request.json().catch(() => null)) as { quoi?: unknown; projetId?: unknown; lire?: unknown; cle?: unknown } | null;
  // Relève des réponses par mail (onglet 💬 Messages d'une journée) : elle interroge la boîte d'envoi et peut durer
  // plusieurs secondes — en action serveur, elle retenait tous les enregistrements pendant ce temps. L'accès au projet
  // est vérifié par la relève elle-même.
  if (corps?.quoi === "mails") {
    if (typeof corps.projetId !== "string" || !corps.projetId) {
      return NextResponse.json({ error: "Projet manquant." }, { status: 400, headers: SANS_CACHE });
    }
    return NextResponse.json(await releverReponsesAuto(corps.projetId), { headers: SANS_CACHE });
  }
  // Fenêtre volante « 🕘 Activité » (28/12/2026) : relue toutes les 20 secondes tant qu'elle est ouverte. La lecture
  // vérifie elle-même le compte, le projet et la section.
  if (corps?.quoi === "activite") {
    const { section } = corps as { section?: unknown };
    return NextResponse.json(
      await lireActivite(typeof corps.projetId === "string" ? corps.projetId : "", (typeof section === "string" ? section : "") as SectionActivite),
      { headers: SANS_CACHE }
    );
  }
  // Chat d'équipe : « en train d'écrire » et réactions. Par cette adresse, et non par une action serveur, pour ne
  // jamais faire attendre un enregistrement (une frappe signale la saisie toutes les 2,5 secondes).
  if (corps?.quoi === "saisie") {
    return NextResponse.json(await signalerSaisie(typeof corps.cle === "string" ? corps.cle : ""), { headers: SANS_CACHE });
  }
  if (corps?.quoi === "reaction") {
    const { id, emoji } = corps as { id?: unknown; emoji?: unknown };
    return NextResponse.json(await reagirMessage(typeof id === "string" ? id : "", typeof emoji === "string" ? emoji : ""), { headers: SANS_CACHE });
  }
  const cle = typeof corps?.cle === "string" ? corps.cle : null;
  const lu = cle && corps?.lire === "chat" ? await lireFil(cle) : cle && corps?.lire === "rappels" ? await lireRappels(cle) : null;
  return NextResponse.json({ lu, etat: await etatEquipe() }, { headers: SANS_CACHE });
}
