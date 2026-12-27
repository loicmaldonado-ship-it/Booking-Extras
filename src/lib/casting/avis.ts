// Avis du·de la réal sur un profil du casting (lien réal).
export type Avis = "oui" | "peut_etre" | "non";

export const AVIS_LIBELLES: Record<Avis, string> = { oui: "Oui", peut_etre: "Peut-être", non: "Non" };

export type AvisReel = { nom: string; role: string; avis: Avis };

export const AVIS_ORDRE: Avis[] = ["oui", "peut_etre", "non"];
// Symbole + mot, jamais la couleur seule (Mathieu est daltonien).
export const AVIS_SYMBOLES: Record<Avis, string> = { oui: "✓", peut_etre: "?", non: "✕" };

export type CompteAvis = Record<Avis, number>;

// Nombre de profils ayant reçu au moins un avis de chaque sorte (un profil peut compter dans deux sortes si deux réal
// ne sont pas d'accord). 27/12/2026 — Loïc : les « Peut-être » du réal ne se voyaient que dans les notifications.
export function compterAvisProfils(avisParProfil: AvisReel[][]): CompteAvis {
  const compte: CompteAvis = { oui: 0, peut_etre: 0, non: 0 };
  for (const avis of avisParProfil) for (const a of AVIS_ORDRE) if (avis.some((x) => x.avis === a)) compte[a] += 1;
  return compte;
}

// Lien réal : ordre des profils d'un rôle d'après les avis reçus (27/12/2026, demande de Loïc). Un « Oui » de n'importe
// quel·le réal fait passer le profil en tête, puis les « Peut-être », puis ceux sans avis ; ceux qui n'ont que des
// « Non » passent à la fin.
export function rangAvis(avis: Avis[]): number {
  if (avis.includes("oui")) return 0;
  if (avis.includes("peut_etre")) return 1;
  return avis.length === 0 ? 2 : 3;
}

// Tri stable : à rang égal, l'ordre voulu par l'équipe est gardé.
export function trierParAvis<T>(items: T[], avisDe: (item: T) => Avis[]): T[] {
  return items
    .map((item, i) => ({ item, i, rang: rangAvis(avisDe(item)) }))
    .sort((a, b) => a.rang - b.rang || a.i - b.i)
    .map((x) => x.item);
}
