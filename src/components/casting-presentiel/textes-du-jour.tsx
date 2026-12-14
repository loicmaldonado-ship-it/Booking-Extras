"use client";

import { useState } from "react";
import { Modale } from "@/components/ui/modale";
import { Button } from "@/components/ui/button";
import { ApercuPdf } from "@/components/casting/apercu-pdf";
import type { TexteDuJour } from "@/lib/casting-presentiel/textes-du-jour";

// Le PDF d'un rôle, lu par la même adresse protégée que l'aperçu (équipe connectée, accès au projet vérifié).
async function lireTexte(roleId: string): Promise<Uint8Array> {
  const res = await fetch(`/casting/roles/${roleId}/pdf`, { credentials: "same-origin" });
  if (!res.ok) throw new Error("introuvable");
  return new Uint8Array(await res.arrayBuffer());
}

function enregistrer(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// « 📄 Textes du jour » : les textes des rôles vus sur cette journée de casting présentiel, réunis dans un document
// mis en page (le nom du rôle en page de titre devant chaque extrait), ou rôle par rôle.
export function TextesDuJour({
  textes,
  projetNom,
  dateLabel,
  lieu,
  nomDocument,
}: {
  textes: TexteDuJour[];
  projetNom: string;
  dateLabel: string;
  lieu: string | null;
  nomDocument: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  // Ce qui est en train de se préparer : « tous », « apercu », ou l'identifiant d'un rôle.
  const [enCours, setEnCours] = useState<string | null>(null);
  const [avancement, setAvancement] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [apercu, setApercu] = useState<File | null>(null);

  const avecTexte = textes.filter((t) => t.aUnTexte);
  const sansTexte = textes.length - avecTexte.length;

  // Document complet (toute la journée) ou d'un seul rôle : couverture seulement pour le complet.
  async function composer(choisis: TexteDuJour[], avecCouverture: boolean) {
    const roles = [];
    for (const t of avecCouverture ? textes : choisis) {
      let octets: Uint8Array | null = null;
      if (t.aUnTexte && choisis.includes(t)) {
        try {
          octets = await lireTexte(t.roleId);
        } catch {
          throw new Error(`Le texte de « ${t.role} » n'a pas pu être lu. Réessaie.`);
        }
      }
      roles.push({ role: t.role, profils: t.profils, octets });
    }
    const { composerTextes } = await import("@/lib/casting-presentiel/textes-pdf");
    return composerTextes({ projet: projetNom, dateLabel, lieu, roles, avecCouverture, surAvancement: (fait) => setAvancement(fait) });
  }

  async function lancer(quoi: "tous" | "apercu" | TexteDuJour) {
    setErreur(null);
    setNote(null);
    setAvancement(0);
    setEnCours(typeof quoi === "string" ? quoi : quoi.roleId);
    try {
      const complet = typeof quoi === "string";
      const { blob, illisibles } = await composer(complet ? avecTexte : [quoi], complet);
      if (!complet && illisibles.length > 0) {
        // Un seul rôle et son PDF ne se laisse pas reprendre : on donne le fichier tel quel plutôt que rien.
        enregistrer(new Blob([(await lireTexte(quoi.roleId)) as BlobPart], { type: "application/pdf" }), quoi.nomFichier);
        setNote(`Le texte de « ${quoi.role} » est téléchargé tel quel, sans page de titre (PDF protégé ou abîmé).`);
        return;
      }
      if (illisibles.length > 0) {
        setNote(
          `Texte non repris dans le document (PDF protégé ou abîmé) : ${illisibles.join(", ")}. Sa page de titre le signale ; télécharge-le à part.`
        );
      }
      if (quoi === "apercu") setApercu(new File([blob], nomDocument, { type: "application/pdf" }));
      else enregistrer(blob, complet ? nomDocument : quoi.nomFichier);
    } catch (e) {
      setErreur(e instanceof Error && e.message.startsWith("Le texte") ? e.message : "Le document n'a pas pu être préparé. Réessaie.");
    } finally {
      setEnCours(null);
    }
  }

  const preparation = `Préparation… ${avancement} / ${avecTexte.length}`;

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOuvert(true)}>
        📄 Textes du jour ({avecTexte.length})
      </Button>
      {ouvert && (
        <Modale
          titre="📄 Textes du jour"
          sousTitre={`Les textes des rôles vus le ${dateLabel.charAt(0).toLowerCase()}${dateLabel.slice(1)}, avec le nom du rôle en page de titre devant chaque extrait.`}
          onClose={() => setOuvert(false)}
          bloquee={enCours !== null}
        >
          {textes.length === 0 ? (
            <p className="text-sm text-text-muted">
              Aucun profil de cette journée n&apos;est rattaché à un rôle : il n&apos;y a pas de texte à proposer.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {avecTexte.length > 0 && (
                <div className="flex flex-col gap-2 rounded-xl border-2 border-border-strong p-3">
                  <p className="text-sm text-text">
                    <strong>Un seul document pour la journée</strong> : couverture avec le sommaire, puis pour chaque rôle
                    son nom, qui passe et à quelle heure, et son texte.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" onClick={() => lancer("tous")} disabled={enCours !== null}>
                      {enCours === "tous"
                        ? preparation
                        : `⬇ Télécharger le document (${avecTexte.length} texte${avecTexte.length > 1 ? "s" : ""})`}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => lancer("apercu")} disabled={enCours !== null}>
                      {enCours === "apercu" ? preparation : "👁️ Aperçu"}
                    </Button>
                  </div>
                </div>
              )}
              <ul className="flex flex-col gap-2">
                {textes.map((t) => (
                  <li
                    key={t.roleId}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border-strong px-3 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-text">{t.role}</span>
                      <span className="block text-xs text-text-muted">
                        {t.profils.length} profil{t.profils.length > 1 ? "s" : ""} ce jour-là
                      </span>
                    </span>
                    {t.aUnTexte ? (
                      <Button
                        type="button"
                        variant="ghost"
                        taille="petit"
                        onClick={() => lancer(t)}
                        disabled={enCours !== null}
                        aria-label={`Télécharger le texte de ${t.role}`}
                      >
                        {enCours === t.roleId ? "Préparation…" : "⬇ Ce rôle seul"}
                      </Button>
                    ) : (
                      <span className="text-xs font-semibold text-text">✕ Pas de texte chargé</span>
                    )}
                  </li>
                ))}
              </ul>
              {sansTexte > 0 && (
                <p className="text-xs text-text-muted">
                  Pour ajouter un texte : sur le rôle, dans le Casting, <strong className="text-text">⚙️ Calibrer</strong> puis
                  choisis le PDF.
                </p>
              )}
              {note && (
                <p role="status" className="text-sm font-semibold text-text">
                  ⚠ {note}
                </p>
              )}
              {erreur && (
                <p role="alert" className="text-sm font-semibold text-danger">
                  ⚠ {erreur}
                </p>
              )}
            </div>
          )}
        </Modale>
      )}
      {apercu && (
        <ApercuPdf
          source={{ fichier: apercu }}
          titre={apercu.name}
          sousTitre="Aperçu du document tel qu'il sera téléchargé."
          onClose={() => setApercu(null)}
        />
      )}
    </>
  );
}
