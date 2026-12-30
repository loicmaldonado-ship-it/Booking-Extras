import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format-date";
import type { MailRevenu } from "@/lib/email/mail-revenu-regles";
import { phraseEchange, type DernierEchange } from "@/lib/messages/dernier-echange-regles";

// Ce que la carte d'un profil dit des messages : préparé par la page, avec l'heure où elle a été lue.
export type SuiviCarte = { echange: DernierEchange | null; mailRevenu: MailRevenu | null; maintenant: string };

// « ✉️ Éléa lui a écrit il y a 2 jours » / « 💬 A répondu hier » : pour ne pas écrire deux fois à la même personne.
export function DernierEchangeLigne({ echange, maintenant, className }: { echange: DernierEchange; maintenant: string; className?: string }) {
  return (
    // L'heure avance entre l'affichage du serveur et celui du navigateur : « il y a 3 min » peut changer d'une minute.
    <span suppressHydrationWarning className={cn("block text-xs font-medium text-text", className)} title={`Dernier échange sur ce projet : ${formatDateTime(echange.le)}`}>
      {echange.sens === "reponse" ? "💬" : echange.canal === "texto" ? "📱" : "✉️"} {phraseEchange(echange, maintenant)}
    </span>
  );
}
