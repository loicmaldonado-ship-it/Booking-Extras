const jourLong = (v: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date(v));
export type LienParents = { sent_at: string | null; expires_at: string; sent_count: number; expire: boolean } | null;

// Où en est le lien de dépôt des parents, en mots.
export function etatLien(lien: LienParents): string {
  if (!lien) return "✉️ Lien pas encore envoyé aux parents";
  if (lien.expire) return `⌛ Lien expiré depuis le ${jourLong(lien.expires_at)}`;
  return `${lien.sent_at ? `✉️ Lien envoyé le ${jourLong(lien.sent_at)}` : "🔗 Lien créé à la main"} · valable jusqu’au ${jourLong(lien.expires_at)}`;
}

