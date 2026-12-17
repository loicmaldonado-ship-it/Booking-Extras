"use client";

// « ↪ Envoyer ailleurs » (16/12/2026, demande de Loïc) : des vidéos / photos posées sur la mauvaise carte (une
// personne qui passe plusieurs rôles a tout mis sur un seul, ou une erreur de profil) partent vers une autre carte du
// projet : un autre rôle de la même personne, ou un autre profil. « Déplacer » les retire d'ici, « Copier » les garde.
import { useEffect, useState, useTransition } from "react";
import Image from "@/components/ui/image";
import { Modale } from "@/components/ui/modale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { correspond } from "@/lib/casting/recherche";
import { cartesPourEnvoi, envoyerMediasCasting, type CarteDestination } from "@/lib/casting/envoyer-medias";

type Video = { path: string; label: string };
type Photo = { id: string; label: string; url: string };

export function EnvoyerMedias({
  entryId,
  nom,
  videos,
  photos,
  depart,
  onClose,
  onFait,
}: {
  entryId: string;
  nom: string;
  videos: Video[];
  photos: Photo[];
  // Ce qui est coché à l'ouverture (la vidéo ou la photo cliquée) ; sans rien, tout est coché.
  depart?: { videos?: string[]; photos?: string[] };
  onClose: () => void;
  onFait?: () => void;
}) {
  const rien = !depart?.videos?.length && !depart?.photos?.length;
  const [videosCochees, setVideosCochees] = useState<Set<string>>(new Set(rien ? videos.map((v) => v.path) : depart?.videos));
  const [photosCochees, setPhotosCochees] = useState<Set<string>>(new Set(rien ? photos.map((p) => p.id) : depart?.photos));
  const [cartes, setCartes] = useState<CarteDestination[] | null>(null);
  const [cible, setCible] = useState<CarteDestination | null>(null);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"deplacer" | "copier">("deplacer");
  const [marquerRecue, setMarquerRecue] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let annule = false;
    cartesPourEnvoi(entryId)
      .then((r) => {
        if (annule) return;
        if (r.error) setErreur(r.error);
        else setCartes(r.cartes ?? []);
      })
      .catch(() => !annule && setErreur("Impossible de charger les cartes : vérifie la connexion."));
    return () => {
      annule = true;
    };
  }, [entryId]);

  const basculer = (set: Set<string>, maj: (s: Set<string>) => void, cle: string) => {
    const s = new Set(set);
    if (s.has(cle)) s.delete(cle);
    else s.add(cle);
    maj(s);
  };

  const memePersonne = (cartes ?? []).filter((c) => c.memePersonne);
  const autres = (cartes ?? []).filter((c) => !c.memePersonne);
  const trouvees = q.trim() ? autres.filter((c) => correspond(`${c.nom} ${c.roleNom}`, q)).slice(0, 30) : [];
  const nb = videosCochees.size + photosCochees.size;
  const quoi = [
    videosCochees.size ? `${videosCochees.size} vidéo${videosCochees.size > 1 ? "s" : ""}` : null,
    photosCochees.size ? `${photosCochees.size} photo${photosCochees.size > 1 ? "s" : ""}` : null,
  ]
    .filter(Boolean)
    .join(" et ");

  function envoyer() {
    if (!cible || nb === 0) return;
    setErreur(null);
    startTransition(async () => {
      const r = await envoyerMediasCasting({
        entryId,
        cibleEntryId: cible.entryId,
        videos: [...videosCochees],
        photos: [...photosCochees],
        mode,
        // Seulement avec des vidéos (la case n'est proposée qu'alors) : des photos seules ne font pas une selftape reçue.
        marquerRecue: marquerRecue && !cible.selftapeRecue && videosCochees.size > 0,
      });
      if (r.error) {
        setErreur(r.error);
        return;
      }
      setFait(`✓ ${quoi} ${mode === "deplacer" ? "déplacée" : "copiée"}${nb > 1 ? "s" : ""} vers ${cible.nom} · ${cible.roleNom}.`);
      onFait?.();
    });
  }

  const boutonCarte = (c: CarteDestination, texte: string) => (
    <button
      key={c.entryId}
      type="button"
      onClick={() => setCible(c)}
      aria-pressed={cible?.entryId === c.entryId}
      className={cn(
        "rounded-full border-2 px-3 py-1 text-left text-sm font-medium transition-colors",
        cible?.entryId === c.entryId ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-text"
      )}
    >
      {texte}
      {c.selftapeRecue ? " · 🎥 selftape reçue" : ""}
    </button>
  );

  if (fait) {
    return (
      <Modale titre="↪ Envoyer ailleurs" onClose={onClose}>
        <p role="status" className="text-sm font-medium">
          {fait}
        </p>
        <div className="flex justify-end">
          <Button type="button" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </Modale>
    );
  }

  return (
    <Modale
      titre="↪ Envoyer ailleurs"
      sousTitre={`Des vidéos ou photos de ${nom} vers une autre carte du projet : un autre de ses rôles, ou un autre profil.`}
      onClose={onClose}
      bloquee={pending}
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">1. Quoi ?</h3>
          {videos.length === 0 && photos.length === 0 && <p className="text-sm text-text-muted">Rien sur cette carte.</p>}
          {videos.map((v) => (
            <label key={v.path} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={videosCochees.has(v.path)}
                onChange={() => basculer(videosCochees, setVideosCochees, v.path)}
                className="h-4 w-4 accent-coral"
              />
              🎥 {v.label}
            </label>
          ))}
          {photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {photos.map((p) => (
                <label key={p.id} className="flex w-20 flex-col items-center gap-1 text-[11px]">
                  <span className="relative block h-20 w-20 overflow-hidden rounded-lg bg-ink-raised-2">
                    <Image src={p.url} alt={p.label} fill sizes="80px" className="object-cover" />
                  </span>
                  <span className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={photosCochees.has(p.id)}
                      onChange={() => basculer(photosCochees, setPhotosCochees, p.id)}
                      aria-label={`Photo ${p.label}`}
                      className="h-4 w-4 accent-coral"
                    />
                    <span className="line-clamp-1">{p.label}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">2. Vers quelle carte ?</h3>
          {cartes === null && !erreur && <p className="text-sm text-text-muted">Chargement des cartes…</p>}
          {cartes !== null && (
            <>
              {memePersonne.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-text-muted">Ses autres rôles</span>
                  <div className="flex flex-wrap gap-1.5">{memePersonne.map((c) => boutonCarte(c, c.roleNom))}</div>
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-text-muted">Un autre profil du projet</span>
                <Input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="🔍 Prénom, nom ou rôle"
                  aria-label="Chercher un profil ou un rôle"
                />
                {q.trim() && trouvees.length === 0 && <p className="text-sm text-text-muted">Personne ne correspond.</p>}
                {trouvees.length > 0 && (
                  <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                    {trouvees.map((c) => boutonCarte(c, `${c.nom} · ${c.roleNom}`))}
                  </div>
                )}
                {cible && !cible.memePersonne && !trouvees.some((c) => c.entryId === cible.entryId) && (
                  <div className="flex flex-wrap gap-1.5">{boutonCarte(cible, `${cible.nom} · ${cible.roleNom}`)}</div>
                )}
              </div>
            </>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">3. Les retirer d&apos;ici ?</h3>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["deplacer", "↪ Déplacer (retirées de cette carte)"],
                ["copier", "⧉ Copier (gardées ici aussi)"],
              ] as const
            ).map(([valeur, texte]) => (
              <button
                key={valeur}
                type="button"
                onClick={() => setMode(valeur)}
                aria-pressed={mode === valeur}
                className={cn(
                  "rounded-full border-2 px-3 py-1 text-sm font-medium transition-colors",
                  mode === valeur ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-text"
                )}
              >
                {texte}
              </button>
            ))}
          </div>
          {cible && !cible.selftapeRecue && videosCochees.size > 0 && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={marquerRecue} onChange={(e) => setMarquerRecue(e.target.checked)} className="mt-0.5 h-4 w-4 accent-coral" />
              <span>
                Compter la selftape comme reçue pour « {cible.roleNom} » (plus de relance ; son lien d&apos;envoi pour ce rôle
                répond « Déjà envoyé », tu peux le rouvrir)
              </span>
            </label>
          )}
        </section>

        {erreur && (
          <p role="alert" className="text-sm text-danger">
            {erreur}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>
            Annuler
          </Button>
          <Button type="button" disabled={pending || !cible || nb === 0} onClick={envoyer}>
            {pending
              ? "Envoi…"
              : !cible
                ? "Choisis une carte"
                : nb === 0
                  ? "Coche une vidéo ou une photo"
                  : `${mode === "deplacer" ? "↪ Déplacer" : "⧉ Copier"} ${quoi} vers ${cible.memePersonne ? cible.roleNom : `${cible.nom} · ${cible.roleNom}`}`}
          </Button>
        </div>
      </div>
    </Modale>
  );
}
