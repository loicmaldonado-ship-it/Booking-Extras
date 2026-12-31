"use client";

import { useState } from "react";
import Image from "@/components/ui/image";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";

// « ⚖️ Comparer » (30/12/2026) : 2 à 4 profils d'un rôle côte à côte — photos, vidéos, âge, taille, avis du réal —
// pour trancher sans ouvrir et refermer les fiches. Rien n'est modifié ici : c'est une fenêtre de lecture.
export type ProfilCompare = {
  id: string;
  nom: string;
  infos: string[]; // « 34 ans », « 1,78 m », « Paris »…
  statut: string;
  avis: string[]; // « Oui — Paul (réal) »
  alerte: string | null; // « Indisponible le 14/01 »
  photos: { id: string; url: string; label: string }[];
  videos: { url: string; label: string }[];
};

const COLONNES: Record<number, string> = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-2 xl:grid-cols-4" };

export function ComparerProfils({
  roleNom,
  profils,
  onRegarder,
  onClose,
}: {
  roleNom: string;
  profils: ProfilCompare[];
  // Une vidéo est lancée : sa selftape compte comme regardée.
  onRegarder: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Modale titre={`⚖️ Comparer — ${roleNom}`} sousTitre={`${profils.length} profils côte à côte. Rien n'est modifié ici.`} onClose={onClose} tresLarge>
      <div className={cn("grid grid-cols-1 gap-4", COLONNES[profils.length] ?? "md:grid-cols-2")}>
        {profils.map((p) => (
          <Colonne key={p.id} profil={p} onRegarder={onRegarder} />
        ))}
      </div>
    </Modale>
  );
}

function Colonne({ profil, onRegarder }: { profil: ProfilCompare; onRegarder: (id: string) => void }) {
  const [photo, setPhoto] = useState(0);
  const principale = profil.photos[photo] ?? profil.photos[0] ?? null;
  return (
    <section aria-label={profil.nom} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border-strong bg-ink p-3">
      <h3 className="break-words text-lg font-bold leading-tight text-text">{profil.nom}</h3>
      <p className="text-sm font-semibold text-text">{profil.infos.length > 0 ? profil.infos.join(" · ") : "Âge et taille non renseignés"}</p>
      <p className="text-sm text-text">
        Statut : <strong className="font-bold">{profil.statut}</strong>
      </p>
      {profil.alerte && <p className="w-fit rounded-full border-2 border-text bg-ink px-2 py-0.5 text-xs font-bold text-text">⚠️ {profil.alerte}</p>}
      <p className="text-sm text-text">
        Avis du réal : {profil.avis.length > 0 ? <strong className="font-bold">{profil.avis.join(" · ")}</strong> : <span className="text-text-muted">aucun pour l&apos;instant</span>}
      </p>

      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-ink-raised">
        {principale ? (
          <Image src={principale.url} alt={`${profil.nom} — ${principale.label}`} fill sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw" className="object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-sm text-text-muted">Pas de photo</span>
        )}
      </div>
      {profil.photos.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {profil.photos.slice(0, 8).map((ph, i) => (
            <button
              key={ph.id}
              type="button"
              onClick={() => setPhoto(i)}
              aria-pressed={i === photo}
              aria-label={`Photo ${i + 1} de ${profil.nom} : ${ph.label}`}
              className={cn("relative h-14 w-11 overflow-hidden rounded-md border-2", i === photo ? "border-text" : "border-border")}
            >
              <Image src={ph.url} alt="" fill sizes="44px" className="object-cover" />
            </button>
          ))}
        </div>
      )}

      {profil.videos.length > 0 ? (
        <div className="flex flex-col gap-2">
          {profil.videos.map((v) => (
            <figure key={v.url} className="flex flex-col gap-1">
              <figcaption className="text-xs font-semibold text-text">🎬 {v.label}</figcaption>
              <video src={v.url} onPlay={() => onRegarder(profil.id)} controls preload="metadata" playsInline className="w-full rounded-lg bg-black" />
            </figure>
          ))}
        </div>
      ) : (
        <p className="text-sm text-text-muted">Pas encore de vidéo.</p>
      )}
    </section>
  );
}
