// Chargement de plusieurs PDF d'un coup dans le calibrage des rôles : chaque fichier est rangé dans le rôle
// dont le nom ressemble au sien. Fonctions pures (testables seules) ; l'envoi des fichiers se fait ensuite
// un par un vers /casting/roles/<id>/pdf, la même route que le PDF ajouté depuis « Calibrer ».
import { normaliser } from "./import-roles";

export type RolePourPdf = { id: string; nom: string; pdfFilename: string | null };

export type Certitude =
  | "exact" // le nom du fichier est exactement le nom du rôle
  | "approchee" // le nom du rôle est contenu dans le nom du fichier (ou l'inverse)
  | "ambigue" // plusieurs rôles possibles : à choisir à la main
  | "aucune"; // aucun rôle ne ressemble

export type Rapprochement = { roleId: string | null; certitude: Certitude };

// Comparaison sans accents ni casse, « _ », « - », « · » et autres séparateurs lus comme des espaces :
// « Le Migrant - Cousin.pdf » et le rôle « Le Migrant · Cousin » donnent la même clé.
export function cleNom(s: string): string {
  return normaliser(s).replace(/[^a-z0-9]+/g, " ").trim();
}

export function sansExtension(nomFichier: string): string {
  return nomFichier.replace(/\.pdf$/i, "");
}

// Vrai si `petit` apparaît dans `grand` en mots entiers (« cousin » dans « 12 cousin eugene », pas dans « cousine »).
function motsContenus(grand: string, petit: string): boolean {
  return ` ${grand} `.includes(` ${petit} `);
}

const LONGUEUR_MIN_APPROCHEE = 3;

export function rapprocherFichier(nomFichier: string, roles: RolePourPdf[]): Rapprochement {
  const fichier = cleNom(sansExtension(nomFichier));
  if (!fichier) return { roleId: null, certitude: "aucune" };
  const cles = roles.map((r) => ({ id: r.id, cle: cleNom(r.nom) })).filter((r) => r.cle);

  const exacts = cles.filter((r) => r.cle === fichier);
  if (exacts.length === 1) return { roleId: exacts[0].id, certitude: "exact" };
  if (exacts.length > 1) return { roleId: null, certitude: "ambigue" };

  // Rapprochement par mots entiers, dans les deux sens ; le rôle au nom le plus long (le plus précis) l'emporte.
  const proches = cles
    .filter((r) => Math.min(r.cle.length, fichier.length) >= LONGUEUR_MIN_APPROCHEE && (motsContenus(fichier, r.cle) || motsContenus(r.cle, fichier)))
    .sort((a, b) => b.cle.length - a.cle.length);
  if (proches.length === 0) return { roleId: null, certitude: "aucune" };
  if (proches.length > 1 && proches[0].cle.length === proches[1].cle.length) return { roleId: null, certitude: "ambigue" };
  return { roleId: proches[0].id, certitude: "approchee" };
}

export function rapprocherPdf(nomsFichiers: string[], roles: RolePourPdf[]): Rapprochement[] {
  return nomsFichiers.map((nom) => rapprocherFichier(nom, roles));
}

export type LigneChoix = { roleId: string; charger: boolean };

// Ce qui sera réellement chargé : une ligne cochée, avec un rôle choisi ; un rôle qui a déjà un PDF n'est remplacé
// que si on l'a demandé ; deux fichiers vers le même rôle : le premier seul est chargé, le second est signalé.
export type Decision = "charger" | "ignore" | "pas_de_role" | "deja_un_pdf" | "doublon";

export function decider(lignes: LigneChoix[], roles: RolePourPdf[], remplacer: boolean): Decision[] {
  const dejaPris = new Set<string>();
  return lignes.map((l) => {
    if (!l.charger) return "ignore";
    if (!l.roleId) return "pas_de_role";
    const role = roles.find((r) => r.id === l.roleId);
    if (!role) return "pas_de_role";
    if (role.pdfFilename && !remplacer) return "deja_un_pdf";
    if (dejaPris.has(l.roleId)) return "doublon";
    dejaPris.add(l.roleId);
    return "charger";
  });
}

// Noms de pièces jointes d'un même mail : « .pdf » garanti, caractères de chemin retirés, et deux fichiers de
// même nom deviennent « nom.pdf » et « nom (2).pdf » plutôt que de s'écraser.
export function nomsPiecesUniques(noms: string[]): string[] {
  const vus = new Map<string, number>();
  return noms.map((brut) => {
    const base = (brut.replace(/[\\/]/g, "_").trim() || "document").replace(/\.pdf$/i, "").slice(0, 150);
    const cle = base.toLowerCase();
    const n = (vus.get(cle) ?? 0) + 1;
    vus.set(cle, n);
    return n === 1 ? `${base}.pdf` : `${base} (${n}).pdf`;
  });
}
