"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Image as ImageIcon, X } from "lucide-react";
import { ACCEPT_IMAGES, prepareImage } from "@/lib/media/compress-image";
import { supprimerPiece } from "@/lib/pieces/actions";
import { PIECES_MAX, tailleLisible, type PieceJointe } from "@/lib/pieces/types";
import { formatDateShort } from "@/lib/format-date";
import { cn } from "@/lib/cn";

// Fichiers (PDF, photos) d'un modèle de message ou de la convocation d'une journée.
// L'ajout part tout de suite (glisser-déposer ou bouton) ; les photos sont réduites avant l'envoi.
export function PiecesJointes({
  cible,
  pieces,
  aide,
}: {
  cible: { modele: string } | { journee: string };
  pieces: PieceJointe[];
  aide?: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoiEnCours, setEnvoiEnCours] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function ajouter(liste: FileList | File[]) {
    setErreur(null);
    const fichiers = Array.from(liste);
    if (pieces.length + fichiers.length > PIECES_MAX) {
      setErreur(`${PIECES_MAX} fichiers maximum.`);
      return;
    }
    for (const brut of fichiers) {
      setEnvoiEnCours(brut.name);
      let fichier = brut;
      if (brut.type !== "application/pdf") {
        const prepare = await prepareImage(brut);
        if ("error" in prepare) {
          setErreur(prepare.error);
          setEnvoiEnCours(null);
          return;
        }
        fichier = prepare.file;
      }
      const fd = new FormData();
      fd.set("fichier", fichier);
      if ("modele" in cible) fd.set("modele", cible.modele);
      else fd.set("journee", cible.journee);
      try {
        const res = await fetch("/api/pieces", { method: "POST", body: fd });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setErreur(json.error ?? "Ajout impossible.");
          setEnvoiEnCours(null);
          return;
        }
      } catch {
        setErreur("Ajout impossible : vérifie ta connexion et réessaie.");
        setEnvoiEnCours(null);
        return;
      }
    }
    setEnvoiEnCours(null);
    router.refresh();
  }

  const { confirmer, fenetre } = useConfirmation();

  async function retirer(id: string) {
    if (!(await confirmer({ titre: "Supprimer cette pièce jointe ?", efface: `efface-${id}` }))) return;
    setErreur(null);
    startTransition(async () => {
      const res = await supprimerPiece(id);
      if (res.error) setErreur(res.error);
      else router.refresh();
    });
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSurvol(false);
        if (e.dataTransfer.files.length) void ajouter(e.dataTransfer.files);
      }}
      className={cn("flex flex-col gap-2 rounded-xl border-2 border-dashed p-3", survol ? "zone-depot zone-depot-active border-coral bg-coral/10" : "zone-depot border-border-strong")}
    >
      {fenetre}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Pièces jointes</p>
        <button
          type="button"
          disabled={!!envoiEnCours || pieces.length >= PIECES_MAX}
          onClick={() => inputRef.current?.click()}
          className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral disabled:opacity-50"
        >
          {envoiEnCours ? `Envoi de ${envoiEnCours}…` : "Ajouter un PDF ou des photos"}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={`application/pdf,${ACCEPT_IMAGES}`}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void ajouter(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {pieces.length === 0 ? (
        <p className="text-xs text-text-muted">{aide ?? "Glisse un fichier ici. Il part avec le message (joint au mail, en lien pour les textos)."}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {pieces.map((p) => (
            <li key={p.id} id={`efface-${p.id}`} className="flex items-center gap-2 text-sm">
              {p.mime === "application/pdf" ? <FileText size={16} className="shrink-0 text-text-muted" /> : <ImageIcon size={16} className="shrink-0 text-text-muted" />}
              <a href={`/piece/${p.token}`} target="_blank" rel="noreferrer" className="min-w-0 truncate hover:underline">
                {p.nom}
              </a>
              <span className="shrink-0 text-xs text-text-muted">
                {tailleLisible(p.taille)} · supprimé le {formatDateShort(p.expire_le.slice(0, 10))}
              </span>
              <button
                type="button"
                aria-label={`Retirer ${p.nom}`}
                disabled={pending}
                onClick={() => retirer(p.id)}
                className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border-strong hover:border-danger hover:text-danger"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-text-muted">Les fichiers sont supprimés automatiquement 3 semaines après le dernier envoi.</p>
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
    </div>
  );
}
