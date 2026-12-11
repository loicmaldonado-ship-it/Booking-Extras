// Supabase (PostgREST) renvoie au plus 1000 lignes par requête, sans
// erreur : au-delà, les lignes manquent en silence. Sur l'annonce « Série
// Britannique » (1310 disponibilités), tous les candidat·es au-delà des
// 1000 premières réponses apparaissaient « pas dispo ». À utiliser pour
// toute requête qui peut grossir avec le nombre de candidatures.
//
// La requête doit avoir un ordre stable (clé unique en dernier), sinon des
// lignes peuvent sauter ou se répéter d'un paquet à l'autre.
const PAQUET = 1000;
// Paquets demandés en même temps, en montée progressive (1, 2, 4, puis 6) : une petite liste reste à une seule requête,
// une table de 80 000 lignes (disponibilités d'une grosse annonce) se lit en une quinzaine de vagues au lieu de 80
// requêtes à la suite. Le résultat est identique (même ordre, mêmes erreurs).
const VAGUES_MAX = 6;

export async function fetchAll<T>(
  paquet: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<{ data: T[]; error: { message: string } | null }> {
  const lignes: T[] = [];
  let prochain = 0;
  for (let taille = 1; ; taille = Math.min(taille * 2, VAGUES_MAX)) {
    const debut = prochain;
    prochain += taille;
    const reponses = await Promise.all(
      Array.from({ length: taille }, (_, k) => {
        const from = (debut + k) * PAQUET;
        // .then() tout de suite : la requête part avec SA plage. Plusieurs appels construits sur la même requête
        // (fetchAll((a, b) => requete.range(a, b))) se marchent dessus sinon : .range() modifie la requête partagée et,
        // lancés ensemble, tous les paquets d'une vague lisaient la même plage (la dernière). 11/12/2026 : les profils
        // entre le 1 000e et le 2 000e (milieu de l'alphabet) manquaient dans « + Ajouter un profil depuis la base ».
        return paquet(from, from + PAQUET - 1).then((r) => r);
      })
    );
    // On relit les réponses dans l'ordre : on s'arrête au premier paquet incomplet ou en erreur.
    for (const { data, error } of reponses) {
      if (error) return { data: lignes, error };
      lignes.push(...(data ?? []));
      if (!data || data.length < PAQUET) return { data: lignes, error: null };
    }
  }
}
