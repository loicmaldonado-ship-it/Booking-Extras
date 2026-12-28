"use client";

import { useNouveaux } from "@/components/ui/use-nouveaux";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { CopyLink } from "@/components/annonces/copy-link";
import { PartageDocOptions } from "@/components/partage/partage-doc-options";
import { SuiviPartageLien } from "@/components/partage/suivi-partage";
import { cn } from "@/lib/cn";
import { setCurrentProjet } from "@/lib/projet-context";
import { createJourneePartageLien, createPartageLien, revokeJourneePartageLien, revokePartageLien, type CategorieLien } from "@/lib/partage/actions";
import { supprimerLienValidation } from "@/lib/validation/actions";
import { GENRES, ORDRE_GENRES, phraseActivite, rangerLiens, type GenreLien, type LienActif } from "@/lib/partage/liens-actifs-regles";

type Projet = { id: string; nom: string; archive: boolean };

// Où se règle ce qui ne se règle pas ici (le lien y a été créé).
const PAGE_GERER: Partial<Record<GenreLien, string>> = { journee: "/bookings", tenues: "/bookings", validation: "/bookings", essayages: "/essayages", casting: "/casting" };

// Jour d'un instant, à l'heure de Paris (identique côté serveur et côté navigateur).
const jourParis = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" });

const boutonLigne =
  "btn inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full border-2 border-border-strong bg-ink px-3 py-1.5 text-sm font-semibold text-text hover:border-text";

// Page Partage : tous les liens ouverts, projet par projet. Pour chacun : ce qu'il montre, qui l'a ouvert, un aperçu
// de ce que voient les collègues, ses réglages, et de quoi le couper (toujours avec confirmation).
export function LiensActifs({ projets, liens }: { projets: Projet[]; liens: LienActif[] }) {
  // Lien qui vient d'être créé : sa ligne sort d'une fente comme un ticket de cinéma, avec le talon « Nouveau lien ».
  const nouveaux = useNouveaux(liens.map((l) => l.cle));
  const router = useRouter();
  const [recherche, setRecherche] = useState("");
  const [genre, setGenre] = useState<GenreLien | null>(null);
  const [sansLien, setSansLien] = useState(liens.length === 0);
  const [fenetre, setFenetre] = useState<{ cle: string; mode: "regler" | "couper" } | null>(null);
  const [changerAdresse, setChangerAdresse] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, demarrer] = useTransition();

  const groupes = useMemo(() => rangerLiens(projets, liens, { recherche, genre, sansLien }), [projets, liens, recherche, genre, sansLien]);
  const parGenre = useMemo(() => {
    const compte = new Map<GenreLien, number>();
    for (const l of liens) compte.set(l.genre, (compte.get(l.genre) ?? 0) + 1);
    return ORDRE_GENRES.filter((g) => compte.has(g)).map((g) => [g, compte.get(g)!] as const);
  }, [liens]);
  const nbProjetsAvecLien = new Set(liens.map((l) => l.projetId)).size;
  const nbSansLien = projets.filter((p) => !p.archive && !liens.some((l) => l.projetId === p.id)).length;
  const surArchives = liens.filter((l) => projets.find((p) => p.id === l.projetId)?.archive).length;

  const lienOuvert = fenetre ? liens.find((l) => l.cle === fenetre.cle) ?? null : null;
  const projetOuvert = lienOuvert ? projets.find((p) => p.id === lienOuvert.projetId) ?? null : null;

  function fermer() {
    setFenetre(null);
    setChangerAdresse(false);
    setErreur(null);
  }

  function agir(action: () => Promise<unknown>, apres?: () => void) {
    setErreur(null);
    demarrer(async () => {
      try {
        const res = await action();
        if (res && typeof res === "object" && "error" in res && res.error) return setErreur(String(res.error));
        apres?.();
        router.refresh();
      } catch {
        setErreur("L'action n'a pas abouti. Réessaie.");
      }
    });
  }

  const creer = (projetId: string, type: "costume" | "documents") => agir(() => createPartageLien(projetId, type));

  function couper(l: LienActif) {
    agir(() => {
      if (l.genre === "journee") return revokeJourneePartageLien(l.projetId, l.date!);
      if (l.genre === "validation") return supprimerLienValidation(l.validationId!);
      return revokePartageLien(l.projetId, l.genre, (l.categorie ?? null) as CategorieLien);
    }, fermer);
  }

  function nouvelleAdresse(l: LienActif) {
    agir(
      () =>
        l.genre === "journee"
          ? createJourneePartageLien(l.projetId, l.date!, l.avecContacts ?? false)
          : createPartageLien(l.projetId, l.genre as Exclude<GenreLien, "journee" | "validation">, (l.categorie ?? null) as CategorieLien),
      () => setChangerAdresse(false)
    );
  }

  const bouton = (actif: boolean) =>
    cn(
      "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors",
      actif ? "border-text bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-text"
    );

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-ink-raised p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            aria-label="Chercher un projet"
            placeholder="🔍 Chercher un projet…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="lg:max-w-xs"
          />
          {parGenre.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Type de lien">
              <button type="button" className={bouton(genre === null)} aria-pressed={genre === null} onClick={() => setGenre(null)}>
                Tous · {liens.length}
              </button>
              {parGenre.map(([g, n]) => (
                <button key={g} type="button" className={bouton(genre === g)} aria-pressed={genre === g} onClick={() => setGenre(genre === g ? null : g)}>
                  {GENRES[g].icone} {GENRES[g].pluriel} · {n}
                </button>
              ))}
            </div>
          )}
          {nbSansLien > 0 && (
            <button type="button" className={cn(bouton(sansLien), "lg:ml-auto")} aria-pressed={sansLien} onClick={() => setSansLien((v) => !v)}>
              ＋ {sansLien ? "Projets sans lien affichés" : "Créer un lien pour un autre projet"} · {nbSansLien}
            </button>
          )}
        </div>
        <p className="text-sm text-text">
          <strong>
            {liens.length} lien{liens.length > 1 ? "s" : ""} ouvert{liens.length > 1 ? "s" : ""}
          </strong>
          {liens.length > 0 && ` sur ${nbProjetsAvecLien} projet${nbProjetsAvecLien > 1 ? "s" : ""}`}. Toute personne qui a l&apos;adresse d&apos;un
          lien ouvert peut le consulter, sans compte.
        </p>
        {surArchives > 0 && (
          <p className="rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm font-semibold text-text">
            ⚠️ {surArchives} lien{surArchives > 1 ? "s" : ""} encore ouvert{surArchives > 1 ? "s" : ""} sur un projet archivé : archiver un projet ne
            coupe pas ses liens.
          </p>
        )}
      </div>

      {erreur && !fenetre && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {erreur}
        </p>
      )}

      {groupes.length === 0 && (
        <div className="rounded-2xl border border-border bg-ink-raised px-6 py-10 text-center text-sm text-text-muted">
          {liens.length === 0 && !sansLien ? "Aucun lien ouvert pour l’instant." : "Aucun projet ne correspond."}
        </div>
      )}

      {groupes.map((p) => {
        const a = (g: GenreLien) => liens.some((l) => l.projetId === p.id && l.genre === g);
        const booking = p.liens.filter((l) => GENRES[l.genre].famille === "booking");
        const casting = p.liens.filter((l) => GENRES[l.genre].famille === "casting");
        return (
          <article key={p.id} className="flex flex-col gap-4 rounded-2xl border-2 border-border-strong bg-ink p-5 shadow-sm" aria-label={p.nom}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-border-strong pb-3">
              <h2 className="text-xl font-bold text-text">{p.nom}</h2>
              <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">
                {p.liens.length === 0 ? "Aucun lien ouvert" : `${p.liens.length} lien${p.liens.length > 1 ? "s" : ""} ouvert${p.liens.length > 1 ? "s" : ""}`}
              </span>
              {p.archive && <span className="rounded-full border-2 border-border-strong px-2.5 py-0.5 text-xs font-bold text-text">📦 Projet archivé</span>}
              {!p.archive && !genre && (!a("costume") || !a("documents")) && (
                <div className="flex flex-wrap gap-2 sm:ml-auto">
                  {!a("costume") && (
                    <Button type="button" variant="secondary" taille="petit" disabled={pending} onClick={() => creer(p.id, "costume")}>
                      ＋ Lien costume
                    </Button>
                  )}
                  {!a("documents") && (
                    <Button type="button" variant="secondary" taille="petit" disabled={pending} onClick={() => creer(p.id, "documents")}>
                      ＋ Lien Documents
                    </Button>
                  )}
                </div>
              )}
            </div>

            {p.liens.length === 0 && (
              <p className="text-sm text-text-muted">
                <strong className="text-text">Lien costume</strong> : une page en trois onglets pour l&apos;équipe costume (trombis et fiches, propositions de
                tenues, essayages). <strong className="text-text">Lien Documents</strong> : trombis et fiches mensuration seulement, pour les autres postes.
              </p>
            )}

            {booking.length > 0 && (
              <div className="flex flex-col gap-3">
                {casting.length > 0 && <h3 className="text-sm font-bold uppercase tracking-wide text-text">Booking</h3>}
                {booking.map((l) => (
                  <LigneLien key={l.cle} lien={l} nouveau={nouveaux.has(l.cle)} onRegler={() => setFenetre({ cle: l.cle, mode: "regler" })} onCouper={() => setFenetre({ cle: l.cle, mode: "couper" })} />
                ))}
              </div>
            )}
            {casting.length > 0 && (
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-bold uppercase tracking-wide text-text">Casting</h3>
                {casting.map((l) => (
                  <LigneLien key={l.cle} lien={l} nouveau={nouveaux.has(l.cle)} onRegler={() => setFenetre({ cle: l.cle, mode: "regler" })} onCouper={() => setFenetre({ cle: l.cle, mode: "couper" })} />
                ))}
              </div>
            )}
          </article>
        );
      })}

      {lienOuvert && projetOuvert && fenetre?.mode === "regler" && (
        <Modale titre={`${GENRES[lienOuvert.genre].icone} ${lienOuvert.titre}`} sousTitre={projetOuvert.nom} onClose={fermer} bloquee={pending} large>
          <CopyLink url={lienOuvert.url} />

          <section className="flex flex-col gap-2">
            <h4 className="text-sm font-bold text-text">Ce que montre ce lien</h4>
            {lienOuvert.options && (lienOuvert.genre === "costume" || lienOuvert.genre === "documents" || lienOuvert.genre === "essayages" || lienOuvert.genre === "tenues") ? (
              <PartageDocOptions projetId={lienOuvert.projetId} type={lienOuvert.genre} options={lienOuvert.options} />
            ) : (
              <>
                <Resume lien={lienOuvert} />
                {PAGE_GERER[lienOuvert.genre] && (
                  <form action={setCurrentProjet.bind(null, lienOuvert.projetId, PAGE_GERER[lienOuvert.genre]!)}>
                    <button type="submit" className={boutonLigne}>
                      ⚙️ Se règle dans {GENRES[lienOuvert.genre].gerer}
                    </button>
                  </form>
                )}
              </>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h4 className="text-sm font-bold text-text">Qui l&apos;a ouvert, commentaires</h4>
            {lienOuvert.genre === "validation" ? (
              <p className="text-sm text-text-muted">{phraseActivite(lienOuvert)}. Les avis et les réponses se lisent dans Bookings, onglet des liens de validation.</p>
            ) : (
              <SuiviPartageLien projetId={lienOuvert.projetId} type={lienOuvert.genre} date={lienOuvert.date} categorie={lienOuvert.categorie ?? null} />
            )}
          </section>

          {lienOuvert.genre !== "validation" && (
            <section className="flex flex-col gap-2 border-t border-border pt-3">
              <h4 className="text-sm font-bold text-text">Changer l&apos;adresse du lien</h4>
              {changerAdresse ? (
                <>
                  <p className="text-sm text-text">
                    L&apos;adresse actuelle ne marchera plus : les personnes qui l&apos;ont devront recevoir la nouvelle. Les réglages et le suivi sont gardés.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" disabled={pending} onClick={() => nouvelleAdresse(lienOuvert)}>
                      Oui, changer l&apos;adresse
                    </Button>
                    <Button type="button" variant="ghost" disabled={pending} onClick={() => setChangerAdresse(false)}>
                      Annuler
                    </Button>
                  </div>
                </>
              ) : (
                <div>
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => setChangerAdresse(true)}>
                    🔄 Nouvelle adresse
                  </Button>
                </div>
              )}
            </section>
          )}
          {erreur && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {erreur}
            </p>
          )}
        </Modale>
      )}

      {lienOuvert && projetOuvert && fenetre?.mode === "couper" && (
        <Modale titre="Couper ce lien ?" sousTitre={`${lienOuvert.titre} · ${projetOuvert.nom}`} onClose={fermer} bloquee={pending}>
          <p className="text-sm text-text">
            Les personnes qui ont ce lien ne pourront plus rien ouvrir
            {lienOuvert.genre === "costume" ? " : ni les trombis et fiches, ni les propositions de tenues, ni les essayages" : ""}. {phraseActivite(lienOuvert)}.
          </p>
          <p className="text-sm text-text-muted">
            {lienOuvert.genre === "validation"
              ? "Les avis et les commentaires laissés sur ce lien sont effacés. Rien d'autre n'est supprimé."
              : "Les réglages du lien sont effacés. Rien d'autre n'est supprimé : tu pourras recréer un lien, avec une nouvelle adresse."}
          </p>
          {erreur && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {erreur}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="danger" disabled={pending} onClick={() => couper(lienOuvert)}>
              Oui, couper le lien
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={fermer}>
              Annuler
            </Button>
          </div>
        </Modale>
      )}
    </div>
  );
}

function Resume({ lien }: { lien: LienActif }) {
  return (
    <p className="text-sm text-text">
      <strong>Montre</strong> : {lien.montre.join(", ")}.
      {lien.masque.length > 0 && (
        <>
          {" "}
          <strong>Ne montre pas</strong> : {lien.masque.join(", ")}.
        </>
      )}
    </p>
  );
}

function LigneLien({ lien, nouveau, onRegler, onCouper }: { lien: LienActif; nouveau: boolean; onRegler: () => void; onCouper: () => void }) {
  const [copie, setCopie] = useState(false);
  const g = GENRES[lien.genre];
  return (
    <div className={nouveau ? "ticket-sort" : undefined}>
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-ink-raised p-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        {nouveau && <span className="ticket-talon">Nouveau lien</span>}
        <p className="text-base font-bold text-text">
          {g.icone} {lien.titre}
          {lien.creeLe && <span className="ml-2 text-xs font-medium text-text-muted">créé le {jourParis(lien.creeLe)}</span>}
        </p>
        <p className="text-sm text-text-muted">{g.pour}</p>
        <Resume lien={lien} />
        <p className="text-sm font-semibold text-text">
          👁 {phraseActivite(lien)}
          {lien.derniereVisite && <span className="font-medium text-text-muted"> · dernière visite le {jourParis(lien.derniereVisite)}</span>}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 lg:max-w-xs lg:justify-end">
        <button
          type="button"
          className={boutonLigne}
          onClick={async () => {
            await navigator.clipboard.writeText(lien.url);
            setCopie(true);
            setTimeout(() => setCopie(false), 2000);
          }}
        >
          {copie ? "✓ Adresse copiée" : "🔗 Copier le lien"}
        </button>
        <a href={lien.apercu} target="_blank" rel="noopener noreferrer" className={boutonLigne} title="Ce que voient les personnes qui ont ce lien. Ta visite n'est pas comptée.">
          👁️ Aperçu
        </a>
        <button type="button" className={boutonLigne} onClick={onRegler}>
          ⚙️ Régler et suivre
        </button>
        <button type="button" className={cn(boutonLigne, "text-danger hover:border-danger")} onClick={onCouper}>
          ✂️ Couper le lien
        </button>
      </div>
    </div>
    </div>
  );
}
