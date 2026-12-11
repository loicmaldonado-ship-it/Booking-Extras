"use client";

import { useState, useTransition } from "react";
import { t, type Lang } from "@/lib/i18n/partage";
import { dateHeure, ts } from "@/lib/i18n/suivi";
import { AccueilVisiteur, useVisiteur } from "@/components/partage/visiteur";
import { commenterProfilPartage, signalerVisitePartage, type CommentaireProfilDoc } from "@/lib/partage/suivi";

// Sous une fiche d'un lien Documents ou Essayages : le fil de ce profil et un champ pour écrire, comme sur le lien
// réal. Les commentaires déjà posés arrivent avec la page (une seule lecture pour toutes les fiches). Jamais imprimé.
export function CommentairesProfilPartage({
  token,
  figurantId,
  initial,
  lang = "fr",
}: {
  token: string;
  figurantId: string;
  initial: CommentaireProfilDoc[];
  lang?: Lang;
}) {
  const moi = useVisiteur();
  const [liste, setListe] = useState(initial);
  const [ouvert, setOuvert] = useState(initial.length > 0);
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, demarrer] = useTransition();

  function envoyer() {
    if (!moi || !texte.trim()) return;
    setErreur(null);
    demarrer(async () => {
      // Le·la visiteur·se doit être connu·e du lien avant d'écrire.
      await signalerVisitePartage(token, moi.id, moi.prenom, moi.role);
      const res = await commenterProfilPartage(token, moi.id, figurantId, texte);
      if (res.error || !res.commentaire) return setErreur(res.error ?? "Le commentaire n'a pas été enregistré.");
      setListe((l) => [...l, res.commentaire!]);
      setTexte("");
    });
  }

  return (
    <div className="print-hide mb-3 flex flex-col gap-2 rounded-xl border-2 border-border-strong bg-ink p-3 text-text">
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        className="self-start rounded-full border-2 border-border-strong px-3 py-1 text-sm font-semibold hover:border-coral"
      >
        💬 {t(lang, "commentaires_profil")} ({liste.length}) {ouvert ? "▾" : "▸"}
      </button>
      {ouvert && (
        <>
          {liste.length === 0 ? (
            <p className="text-sm text-text-muted">{t(lang, "aucun_commentaire_profil")}</p>
          ) : (
            <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto">
              {liste.map((c) => (
                <div key={c.id} className="rounded-xl border border-border bg-ink px-3 py-2 text-sm">
                  <span className="block text-[11px] text-text-muted">
                    {c.auteur} · {dateHeure(c.created_at, lang)}
                  </span>
                  <span className="whitespace-pre-wrap">{c.texte}</span>
                </div>
              ))}
            </div>
          )}
          {!moi ? (
            <AccueilVisiteur inline lang={lang} />
          ) : (
            <div className="flex gap-2">
              <textarea
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder={t(lang, "mot_profil")}
                className="min-w-0 flex-1 rounded-lg border border-border-strong bg-ink px-2.5 py-1.5 text-sm outline-none focus:border-coral"
              />
              <button
                type="button"
                onClick={envoyer}
                disabled={pending || !texte.trim()}
                className="self-end rounded-full bg-coral px-4 py-2 text-sm font-semibold text-ink hover:bg-coral-hover disabled:opacity-40"
              >
                {ts(lang, "envoyer")}
              </button>
            </div>
          )}
          {erreur && <p role="alert" className="text-xs font-semibold text-danger">{erreur}</p>}
        </>
      )}
    </div>
  );
}
