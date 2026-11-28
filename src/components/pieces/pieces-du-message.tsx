"use client";

import { FileText, Image as ImageIcon, X } from "lucide-react";
import { tailleLisible, type PieceJointe } from "@/lib/pieces/types";

// Fichiers qui partent avec un message en cours de rédaction : on peut en retirer pour cet envoi seulement.
export function PiecesDuMessage({
  pieces,
  onRetirer,
  note,
}: {
  pieces: PieceJointe[];
  onRetirer?: (id: string) => void;
  note?: string;
}) {
  if (pieces.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border-strong px-3 py-2">
      <p className="text-xs font-semibold">Pièces jointes ({pieces.length})</p>
      <ul className="flex flex-wrap gap-2">
        {pieces.map((p) => (
          <li key={p.id} className="flex items-center gap-1.5 rounded-full border border-border-strong px-2.5 py-1 text-xs">
            {p.mime === "application/pdf" ? <FileText size={14} /> : <ImageIcon size={14} />}
            <span className="max-w-[16rem] truncate">{p.nom}</span>
            <span className="text-text-muted">{tailleLisible(p.taille)}</span>
            {onRetirer && (
              <button type="button" aria-label={`Ne pas joindre ${p.nom}`} onClick={() => onRetirer(p.id)} className="flex h-4 w-4 items-center justify-center rounded-full hover:text-danger">
                <X size={12} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-text-muted">{note ?? "Joints aux mails ; les textos et l'espace de la personne reçoivent un lien."}</p>
    </div>
  );
}
