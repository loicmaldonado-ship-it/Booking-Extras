import { getModelesEquipe } from "@/lib/templates/equipe";
import { ModelesContenu } from "@/components/templates/modeles-contenu";
import { Mail } from "lucide-react";
import { piecesDesModeles } from "@/lib/pieces/data";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Modèles de messages" };

export default async function ModelesPage() {
  const templates = await getModelesEquipe();
  const mesModeles = templates.filter((t) => t.equipe_id);
  const modelesDeBase = templates.filter((t) => !t.equipe_id);
  const pieces = await piecesDesModeles(mesModeles.map((t) => t.id));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-semibold"><Mail size={28} strokeWidth={1.75} />Modèles de messages</h1>
        <p className="mt-1 text-text-muted">
          Des messages type (relance, annulation, infos pratiques…) à envoyer en un clic depuis l&apos;onglet Message
          d&apos;une journée. <code className="text-coral">{"{prenom}"}</code> est remplacé par le vrai prénom à
          l&apos;envoi. Tu peux joindre des PDF ou des photos à un modèle une fois créé.
        </p>
      </div>

      <ModelesContenu mesModeles={mesModeles} modelesDeBase={modelesDeBase} pieces={pieces} />
    </div>
  );
}
