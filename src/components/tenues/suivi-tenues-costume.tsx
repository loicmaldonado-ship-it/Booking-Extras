"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useVisiteur } from "@/components/partage/visiteur";
import { SuiviTenues, type ActionsSuivi } from "@/components/tenues/suivi-tenues";
import { avisPhotoCostume, ecrireCostume } from "@/lib/tenues/public-actions";
import type { DemandeTenue } from "@/lib/tenues/types";

// Lien de l'équipe costume : mêmes fiches que l'onglet de l'équipe casting, signées du prénom donné à l'arrivée.
export function SuiviTenuesCostume({ token, demandes }: { token: string; demandes: DemandeTenue[] }) {
  const router = useRouter();
  const moi = useVisiteur();
  const nom = moi?.prenom ?? "";
  const actions: ActionsSuivi = useMemo(
    () => ({
      avis: (photoId, statut, avis) => avisPhotoCostume(token, photoId, statut, avis, nom),
      ecrire: (demandeId, corps) => ecrireCostume(token, demandeId, corps, nom),
      apres: () => router.refresh(),
    }),
    [token, nom, router]
  );
  return <SuiviTenues demandes={demandes} actions={actions} afficherDate ecrireAuxSortis={false} vide="Aucune demande de tenues pour l'instant." />;
}
