import type { ReactNode } from "react";

// Libellé d'un bouton d'envoi : son texte habituel, puis « Envoi… » (points qui respirent), puis « ✓ Envoyé » avec une
// coche qui se dessine. Le retour reste sur le bouton cliqué (pas de bandeau flottant) et le texte dit toujours l'état.
export function LibelleEnvoi({
  etat,
  children,
  enCours = "Envoi",
  envoye = "Envoyé",
}: {
  etat: "pret" | "envoi" | "envoye";
  children: ReactNode;
  enCours?: string;
  envoye?: string;
}) {
  if (etat === "envoi") {
    return (
      <span className="inline-flex items-center" role="status">
        {enCours}
        <span className="points-envoi" aria-hidden="true">
          <span>.</span>
          <span>.</span>
          <span>.</span>
        </span>
      </span>
    );
  }
  if (etat === "envoye") {
    return (
      <span className="envoye-pop items-center gap-1.5">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
          <path className="coche-trace" d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {envoye}
      </span>
    );
  }
  return <>{children}</>;
}
