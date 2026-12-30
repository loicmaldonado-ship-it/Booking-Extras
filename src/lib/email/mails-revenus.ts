import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { lireParLots } from "@/lib/supabase/par-lots";
import type { MailRevenu, RaisonRetour } from "@/lib/email/mail-revenu-regles";

const cle = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();

// Adresses qui ne marchent pas, parmi celles des profils affichés. La réponse se lit avec `mailRevenuDe`.
export async function lireMailsRevenus(emails: (string | null | undefined)[]): Promise<Map<string, MailRevenu>> {
  const liste = [...new Set(emails.map(cle))].filter(Boolean);
  if (liste.length === 0) return new Map();
  const supabase = createAdminClient();
  const { data } = await lireParLots<{ email: string; revenu_le: string; raison: RaisonRetour }>(liste, (lot, from, to) =>
    supabase.from("emails_revenus").select("email, revenu_le, raison").in("email", lot).order("email").range(from, to)
  );
  return new Map(data.map((r) => [r.email, { le: r.revenu_le, raison: r.raison }]));
}

// L'adresse à qui le site écrit : celle du profil, sinon celle de son agent.
export function mailRevenuDe(revenus: Map<string, MailRevenu>, f: { email?: string | null; agent_email?: string | null } | null | undefined): MailRevenu | null {
  return revenus.get(cle(f?.email) || cle(f?.agent_email)) ?? null;
}
