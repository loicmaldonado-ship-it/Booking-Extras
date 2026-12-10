import { nomComplet, trierParNom } from "@/lib/noms";
import Image from "@/components/ui/image";
import { createAdminClient } from "@/lib/supabase/admin";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { ButtonLink } from "@/components/ui/button";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { portraitPresentiel } from "@/lib/casting-presentiel/portrait";
import { formatDateLong } from "@/lib/format-date";
import { idsOrNone, requireProjetAccess } from "@/lib/auth/session";
import type { Creneau } from "@/components/essayages/creneaux-panel";

export const dynamic = "force-dynamic";

type EntryRow = {
  id: string;
  creneau_id: string | null;
  statut: string;
  figurant_id: string;
  role_id: string | null;
  figurants: { prenom: string; nom: string; telephone: string | null } | null;
  casting_roles: { nom: string } | null;
};

function heureLabel(h: string) {
  return h.slice(0, 5);
}

export default async function CastingPresentielPlanningPage({
  searchParams,
}: {
  searchParams: Promise<{ projet_id?: string; date?: string; vue?: string }>;
}) {
  const { projet_id, date, vue } = await searchParams;
  if (!projet_id || !date) {
    return <p className="text-text-muted">Choisis un projet et une date.</p>;
  }
  await requireProjetAccess(projet_id);
  const isTrombi = vue === "trombi";

  const supabase = createAdminClient();
  const [{ data: projet }, { data: journee }] = await Promise.all([
    supabase.from("projets").select("nom").eq("id", projet_id).single(),
    supabase.from("casting_presentiel_journees").select("id, lieu").eq("projet_id", projet_id).eq("date", date).single(),
  ]);

  if (!journee) {
    return <p className="text-text-muted">Cette journée n&apos;existe pas.</p>;
  }

  const [{ data: entries }, { data: creneaux }] = await Promise.all([
    supabase
      .from("casting_presentiel_entries")
      .select("id, creneau_id, statut, figurant_id, role_id, figurants(prenom, nom, telephone), casting_roles!casting_presentiel_entries_role_id_fkey(nom)")
      .eq("journee_id", journee.id)
      .returns<EntryRow[]>(),
    supabase
      .from("casting_presentiel_creneaux")
      .select("id, heure_debut, heure_fin, capacite")
      .eq("journee_id", journee.id)
      .order("heure_debut")
      .returns<Creneau[]>(),
  ]);

  const rows = trierParNom(entries ?? [], (e) => e.figurants);
  const sansCreneau = rows.filter((r) => !r.creneau_id);
  const [photosByFigurant, { data: entreesProjet }] = await Promise.all([
    getPhotosByFigurantId(rows.map((r) => r.figurant_id)),
    supabase.from("casting_entries").select("id, figurant_id, role_id, photo_vignette_id").eq("projet_id", projet_id).in("figurant_id", idsOrNone(rows.map((r) => r.figurant_id))),
  ]);
  const entreesDuProjet = new Set((entreesProjet ?? []).map((e) => e.id as string));
  // Même photo que sur la carte du Casting (même personne, même rôle).
  const carteParPersonneRole = new Map(
    (entreesProjet ?? []).map((e) => [`${e.figurant_id}:${e.role_id}`, { id: e.id as string, photo_vignette_id: (e.photo_vignette_id as string | null) ?? null }])
  );
  const portraitUrl = (r: EntryRow) =>
    portraitPresentiel(
      photosByFigurant.get(r.figurant_id),
      projet_id,
      entreesDuProjet,
      r.role_id ? (carteParPersonneRole.get(`${r.figurant_id}:${r.role_id}`) ?? null) : null
    );

  const baseUrl = `/casting/presentiel/journee/planning?projet_id=${projet_id}&date=${date}`;

  function TrombiCard({ r }: { r: EntryRow }) {
    return (
      <div className="flex w-24 flex-col items-center gap-0.5 text-center">
        <div className="relative h-32 w-24 overflow-hidden rounded bg-gray-100">
          {portraitUrl(r) && (
            <Image src={portraitUrl(r)!} alt="" fill className="object-cover" />
          )}
        </div>
        <span className="block w-24 break-words text-[10px] font-medium leading-tight">
          {r.figurants ? nomComplet(r.figurants) : "—"}
        </span>
        {r.casting_roles?.nom && (
          <span className="block w-24 break-words text-[8px] leading-tight text-gray-500">{r.casting_roles.nom}</span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <BandeauProjet
        className="print-hide"
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href={`/casting?journee=${date}`}>
              ← Retour à la journée
            </ButtonLink>
            📄 Planning du casting présentiel
          </>
        }
        nom={projet?.nom ?? ""}
        infos={<span className="text-xl font-semibold text-text first-letter:uppercase">📅 {formatDateLong(date)}</span>}
        actions={
          <>
            <ButtonLink href={baseUrl} variant={isTrombi ? "secondary" : "primary"}>
              Liste
            </ButtonLink>
            <ButtonLink href={`${baseUrl}&vue=trombi`} variant={isTrombi ? "primary" : "secondary"}>
              Trombi
            </ButtonLink>
            <DownloadPdfButton filename={`casting-presentiel-${date}${isTrombi ? "-trombi" : ""}.pdf`} />
            <PrintButton />
          </>
        }
      />

      <PrintSheet>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1 border-b border-gray-200 pb-4">
            <h2 className="text-xl font-semibold">{projet?.nom}</h2>
            <p className="text-sm text-gray-600">Casting présentiel — {formatDateLong(date)}</p>
            {journee.lieu && <p className="text-sm text-gray-600">Lieu : {journee.lieu}</p>}
          </div>

          {creneaux && creneaux.length > 0 ? (
            <div className="flex flex-col gap-4">
              {creneaux.map((c) => {
                const assigned = rows.filter((r) => r.creneau_id === c.id);
                return (
                  <div key={c.id} className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-semibold text-gray-900">
                      {heureLabel(c.heure_debut)}–{heureLabel(c.heure_fin)} ({assigned.length}/{c.capacite})
                    </h3>
                    {assigned.length === 0 ? (
                      <p className="pl-3 text-xs text-gray-400">—</p>
                    ) : isTrombi ? (
                      <div className="flex flex-wrap gap-x-3 gap-y-2 pl-1">
                        {assigned.map((r) => (
                          <TrombiCard key={r.id} r={r} />
                        ))}
                      </div>
                    ) : (
                      <table className="w-full text-sm">
                        <tbody>
                          {assigned.map((r) => (
                            <tr key={r.id} className="border-b border-gray-100">
                              <td className="w-10 py-1">
                                <div className="relative h-8 w-8 overflow-hidden rounded-full bg-gray-100">
                                  {portraitUrl(r) && (
                                    <Image src={portraitUrl(r)!} alt="" fill className="object-cover" />
                                  )}
                                </div>
                              </td>
                              <td className="py-1 pr-3 font-medium text-gray-900">
                                {r.figurants ? nomComplet(r.figurants) : "—"}
                              </td>
                              <td className="py-1 pr-3 text-gray-600">{r.casting_roles?.nom ?? ""}</td>
                              <td className="py-1 pr-3 text-gray-600">{r.figurants?.telephone ?? ""}</td>
                              <td className="py-1 text-gray-600">{r.statut}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-gray-500">Aucun créneau calibré pour cette journée.</p>
          )}

          {sansCreneau.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-gray-200 pt-4">
              <h3 className="text-sm font-semibold text-gray-900">Sans créneau ({sansCreneau.length})</h3>
              {isTrombi ? (
                <div className="flex flex-wrap gap-x-3 gap-y-2 pl-1">
                  {sansCreneau.map((r) => (
                    <TrombiCard key={r.id} r={r} />
                  ))}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {sansCreneau.map((r) => (
                      <tr key={r.id} className="border-b border-gray-100">
                        <td className="w-10 py-1">
                          <div className="relative h-8 w-8 overflow-hidden rounded-full bg-gray-100">
                            {portraitUrl(r) && (
                              <Image src={portraitUrl(r)!} alt="" fill className="object-cover" />
                            )}
                          </div>
                        </td>
                        <td className="py-1 pr-3 font-medium text-gray-900">
                          {r.figurants ? nomComplet(r.figurants) : "—"}
                        </td>
                        <td className="py-1 pr-3 text-gray-600">{r.casting_roles?.nom ?? ""}</td>
                        <td className="py-1 pr-3 text-gray-600">{r.figurants?.telephone ?? ""}</td>
                        <td className="py-1 text-gray-600">{r.statut}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </PrintSheet>
    </div>
  );
}
