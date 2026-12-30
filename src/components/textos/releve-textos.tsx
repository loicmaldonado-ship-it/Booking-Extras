"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { releverTextos } from "@/lib/releve-client";
import { demanderReleveTextos } from "@/lib/textos/actions";
import { phraseReleve } from "@/lib/textos/demande-regles";

const PAS_MS = 8000;
// Le relais passe au plus une fois par minute, et un texto en cours d'envoi peut le retenir quelques minutes.
const PATIENCE_MS = 5 * 60_000;

// « 📱 Relever les textos » (30/12/2026, Loïc : « on relève par texto que sur demande ») : les réponses aux textos
// envoyés depuis le site ne remontent plus toutes seules. `onFini` recharge ce que la page affiche.
export function ReleveTextos({ onFini }: { onFini: () => void }) {
  const [depuis, setDepuis] = useState<number | null>(null);
  const [message, setMessage] = useState<{ texte: string; erreur?: boolean } | null>(null);
  const fini = useRef(onFini);
  useEffect(() => {
    fini.current = onFini;
  }, [onFini]);

  async function demander() {
    setMessage(null);
    setDepuis(Date.now());
    const res = await demanderReleveTextos().catch(() => ({ error: "La demande n'a pas pu partir, réessaie." }));
    if (res.error) {
      setDepuis(null);
      setMessage({ texte: res.error, erreur: true });
    } else if ("macAbsent" in res && res.macAbsent) {
      setDepuis(null);
      setMessage({ texte: "Ton Mac ne répond pas. S'il se connecte dans l'heure, il relèvera les textos ; sinon, reclique.", erreur: true });
    }
  }

  useEffect(() => {
    if (depuis === null) return;
    let actif = true;
    const minuteur = setInterval(async () => {
      const etat = await releverTextos();
      if (!actif) return;
      if (etat && !etat.enCours) {
        setDepuis(null);
        if (etat.erreur) {
          setMessage({
            texte: etat.erreur === "acces" ? "Ton Mac n'autorise pas la lecture de Messages (Mon compte → Textos en masse)." : etat.erreur,
            erreur: true,
          });
        } else {
          setMessage({ texte: phraseReleve(etat.nouvelles) });
          if (etat.nouvelles > 0) fini.current();
        }
      } else if (Date.now() - depuis > PATIENCE_MS) {
        setDepuis(null);
        setMessage({ texte: "Ton Mac n'a pas encore répondu. Recharge la page dans quelques minutes.", erreur: true });
      }
    }, PAS_MS);
    return () => {
      actif = false;
      clearInterval(minuteur);
    };
  }, [depuis]);

  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        disabled={depuis !== null}
        onClick={demander}
        title="Lit sur ton Mac les réponses aux textos que tu as envoyés depuis le site. Rien n'est lu sans ce clic."
      >
        {depuis !== null ? "📱 Relève en cours…" : "📱 Relever les textos"}
      </Button>
      <span role="status" className={message?.erreur ? "text-sm font-semibold text-danger" : "text-sm font-semibold text-text"}>
        {depuis !== null ? "Ton Mac lit les réponses, une à deux minutes." : message?.texte}
      </span>
    </span>
  );
}
