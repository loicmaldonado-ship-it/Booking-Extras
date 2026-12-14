import Link from "@/components/ui/lien";
import Image from "@/components/ui/image";
import { Card } from "@/components/ui/card";
import { adresseDocument, adresseJournee, type DocumentsShareContext } from "@/lib/partage/data";
import { getJournees } from "@/lib/bookings/journees";
import { getConfirmedBookings, pickPortrait } from "@/lib/documents/data";
import { getPhotosDocumentsProjet } from "@/lib/documents/photos-projet";
import { cleGroupe, familleATitrer, LIBELLE_FAMILLE, parFamille, rangerParCachetEtFonction } from "@/lib/documents/ordre";
import { computeAge, formatHeureConvocation } from "@/lib/documents/fields";
import { aujourdhuiIsoParis, formatDateLong, formatDateShort } from "@/lib/format-date";
import { sortiesDuProjet, type SortiesProjet } from "@/lib/bookings/sorties";
import { journeeAffichee } from "@/lib/partage/journee-affichee";
import { nomComplet } from "@/lib/noms";
import { cn } from "@/lib/cn";
import { t, tCachet, localeFor, type Lang } from "@/lib/i18n/partage";

const PASTILLE = "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors";
const ACTIVE = "border-text bg-coral text-ink";
const REPOS = "border-border-strong bg-ink text-text hover:border-text";

// Aperçu du booking d'un lien Documents ou costume (11/12/2026) : les journées en onglets, et pour la journée choisie
// les personnes confirmées — rangées par cachet puis par fonction, comme le trombi — avec le trombi et les fiches
// mensuration à télécharger. Depuis le 14/12/2026 : un bloc par catégorie (silhouettes, doublures, figurant·es), avec
// ses propres PDF, et la fiche mensuration d'une seule personne sous chaque vignette. Lecture seule, toujours à jour : seules les personnes confirmées y figurent.
export async function ContenuDocuments({
  token,
  share,
  lang,
  apercu = false,
  date: demandee,
}: {
  token: string;
  share: DocumentsShareContext;
  lang: Lang;
  apercu?: boolean;
  date?: string;
}) {
  const { projet, dateLock, showContacts, options } = share;
  const [journees, sorties] = await Promise.all([dateLock ? [] : getJournees(projet.id), sortiesDuProjet(projet.id)]);
  const date = dateLock ?? journeeAffichee(journees.map((j) => j.date), demandee, aujourdhuiIsoParis());

  if (!date) return <p className="text-sm text-text-muted">{t(lang, "aucune_journee")}</p>;

  const bookings = rangerParCachetEtFonction(await getConfirmedBookings(projet.id, date), (b) => ({
    cachet: b.cachet,
    fonction: b.fonction,
    nom: b.figurant.nom,
    prenom: b.figurant.prenom,
  }));
  const photos = await getPhotosDocumentsProjet(projet.id, bookings.map((b) => b.figurant.id));

  // D'abord la catégorie — silhouettes, doublures, figurant·es : chacune a son bloc, son compte et ses PDF — puis,
  // dedans, un intertitre par cachet · fonction, avec le nombre de personnes.
  const familles = parFamille(bookings, (b) => b.cachet).map(({ famille, membres }) => {
    const groupes: { cle: string; titre: string; membres: typeof bookings }[] = [];
    for (const b of membres) {
      const cle = cleGroupe(b);
      const dernier = groupes[groupes.length - 1];
      if (dernier?.cle === cle) dernier.membres.push(b);
      else {
        const cachet = b.cachet ? tCachet(lang, b.cachet) ?? b.cachet : t(lang, "cachet_non_assigne");
        groupes.push({ cle, titre: `${cachet} · ${b.fonction?.trim() || t(lang, "sans_fonction_assignee")}`, membres: [b] });
      }
    }
    return { famille, membres, groupes };
  });
  const titrer = familleATitrer(familles);

  return (
    <div className="flex flex-col gap-4">
      {!dateLock && (
        <nav className="flex flex-wrap items-center gap-2" aria-label={t(lang, "journees_tournage")}>
          {journees.map((j) => (
            <Link
              key={j.id}
              href={adresseJournee(token, j.date, share.costume, lang, apercu)}
              aria-current={j.date === date ? "page" : undefined}
              className={cn(PASTILLE, j.date === date ? ACTIVE : REPOS)}
            >
              {formatDateShort(j.date)} · {j.confirmes} {t(lang, j.confirmes > 1 ? "confirmes" : "confirme")}
            </Link>
          ))}
        </nav>
      )}

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">{t(lang, "booking_du_jour", { date: formatDateLong(date, localeFor(lang)) })}</h2>
            <p className="mt-1 text-sm font-semibold text-text">
              {bookings.length} {t(lang, bookings.length > 1 ? "confirmes" : "confirme")}
            </p>
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <div className="flex flex-wrap gap-2">
              <Link href={adresseDocument(token, "trombis", date, lang, apercu, true)} className={cn(PASTILLE, "border-text bg-text text-ink hover:opacity-90")}>
                {t(lang, "telecharger_trombi")}
              </Link>
              <Link href={adresseDocument(token, "fiches", date, lang, apercu, true)} className={cn(PASTILLE, "border-text bg-text text-ink hover:opacity-90")}>
                {t(lang, "telecharger_fiches_mensu")}
              </Link>
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <Link href={adresseDocument(token, "trombis", date, lang, apercu)} className={cn(PASTILLE, REPOS)}>
                {t(lang, "voir_trombi")}
              </Link>
              <Link href={adresseDocument(token, "fiches", date, lang, apercu)} className={cn(PASTILLE, REPOS)}>
                {t(lang, "voir_fiches")}
              </Link>
            </div>
          </div>
        </div>

        <NeViennentPlus liste={sorties.nomsParDate.get(date)} lang={lang} />

        {bookings.length === 0 && <p className="text-sm text-text-muted">{t(lang, "aucun_booking_confirme")}</p>}

        {familles.map((fam) => (
          <section key={fam.famille} data-famille={fam.famille} className="flex flex-col gap-3">
            {titrer && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-text bg-ink px-3 py-2" data-cadre="libre">
                <h3 className="text-lg font-bold text-text">
                  {LIBELLE_FAMILLE[fam.famille][lang]} ({fam.membres.length})
                </h3>
                {/* Les PDF de cette catégorie seule (inutile s'il n'y en a qu'une : ce sont les boutons du haut). */}
                {familles.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={adresseDocument(token, "trombis", date, lang, apercu, true, { famille: fam.famille })}
                      className={cn(PASTILLE, REPOS, "px-3 py-1.5")}
                    >
                      {t(lang, "telecharger_trombi_court")}
                    </Link>
                    <Link
                      href={adresseDocument(token, "fiches", date, lang, apercu, true, { famille: fam.famille })}
                      className={cn(PASTILLE, REPOS, "px-3 py-1.5")}
                    >
                      {t(lang, "telecharger_fiches_court")}
                    </Link>
                  </div>
                )}
              </div>
            )}
        {fam.groupes.map((g) => (
          <section key={g.cle} className="flex flex-col gap-2">
            <h3 className="border-b-2 border-border-strong pb-1 text-sm font-bold uppercase tracking-wide text-text">
              {g.titre} ({g.membres.length})
            </h3>
            {/* Vignettes façon trombi : la photo, le nom dessous, puis l'essentiel en petit. */}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3">
              {g.membres.map((b) => {
                const f = b.figurant;
                const portrait = pickPortrait(photos.get(f.id), projet.id);
                const age = options.age ? computeAge(f.date_naissance) : null;
                const identite = [age !== null ? `${age} ${t(lang, "ans")}` : null, options.ville ? f.ville : null].filter(Boolean);
                const tailles = [
                  f.taille_cm ? `${f.taille_cm} cm` : null,
                  f.veste ? `${t(lang, "veste")} ${f.veste}` : null,
                  f.pantalon ? `${t(lang, "pantalon")} ${f.pantalon}` : null,
                  f.pointure ? `${t(lang, "pointure")} ${f.pointure}` : null,
                ].filter(Boolean);
                return (
                  <li key={b.id} className="flex flex-col gap-1 rounded-xl border-2 border-border-strong bg-ink p-2 text-center">
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-ink-raised">
                      {portrait?.url && <Image src={portrait.url} alt="" fill sizes="180px" className="object-cover" />}
                    </div>
                    <p className="text-sm font-semibold leading-tight text-text">{nomComplet(f)}</p>
                    <p className="text-xs font-semibold text-text">
                      {b.heure_convocation ? t(lang, "convoque_a", { heure: formatHeureConvocation(b.heure_convocation) }) : t(lang, "heure_a_venir")}
                    </p>
                    {identite.length > 0 && <p className="text-xs text-text-muted">{identite.join(" · ")}</p>}
                    {tailles.length > 0 && <p className="text-xs text-text-muted">{tailles.join(" · ")}</p>}
                    {showContacts && f.telephone && (
                      <a href={`tel:${f.telephone.replace(/\s/g, "")}`} className="text-xs font-semibold text-text underline">
                        📞 {f.telephone}
                      </a>
                    )}
                    {showContacts && f.email && (
                      <a href={`mailto:${f.email}`} title={f.email} className="truncate text-xs font-semibold text-text underline">
                        ✉️ {f.email}
                      </a>
                    )}
                    {/* La fiche mensuration de cette personne seule, en PDF. */}
                    <Link
                      href={adresseDocument(token, "fiches", date, lang, apercu, true, { profil: f.id })}
                      aria-label={`${t(lang, "telecharger_sa_fiche")} — ${nomComplet(f)}`}
                      className="mt-auto rounded-full border-2 border-border-strong bg-ink px-2 py-1 text-xs font-semibold text-text hover:border-text"
                    >
                      {t(lang, "telecharger_sa_fiche")}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
          </section>
        ))}
      </Card>
    </div>
  );
}

// Jour d'un horodatage, vu de Paris (et non en UTC : un changement fait à 0 h 30 serait daté de la veille).
const jourParis = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

// Confirmé·es puis annulé·es, désisté·es ou retiré·es de la journée : la trace reste, pour ne plus les contacter.
// Toujours écrit en toutes lettres (jamais la couleur seule).
export function NeViennentPlus({ liste, lang }: { liste: SortiesProjet["nomsParDate"] extends Map<string, infer L> ? L | undefined : never; lang: Lang }) {
  if (!liste || liste.length === 0) return null;
  return (
    <div className="rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm text-text">
      <p className="font-bold">
        ⛔ {t(lang, liste.length > 1 ? "ne_viennent_plus" : "ne_vient_plus")} ({liste.length})
      </p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {liste.map((s) => (
          <li key={s.figurantId}>
            <span className="font-semibold line-through decoration-2">{s.nom}</span> — {t(lang, `sortie_${s.motif}`)}{" "}
            <span className="text-text-muted">{t(lang, "le_date", { date: formatDateShort(jourParis(s.le)) })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
