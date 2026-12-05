
import { ButtonLink } from "@/components/ui/button";
export function BackToJournee({ projetId, date }: { projetId: string; date: string }) {
  return (
    <ButtonLink variant="ghost" taille="petit" className="print-hide self-start"
      href={`/bookings/documents?projet_id=${projetId}&date=${date}`}
    >
      ← Retour à la journée
    </ButtonLink>
  );
}
