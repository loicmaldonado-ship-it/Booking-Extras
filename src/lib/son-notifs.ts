// Petits sons des notifications (13/12/2026, demande de Loïc). Quelques notes douces, fabriquées par le navigateur
// (Web Audio) : aucun fichier à télécharger. Réglage par appareil (mémoire du navigateur), activé au départ, avec un
// bouton visible dans le panneau de la cloche pour le couper.
//
// Limites voulues ou imposées :
//  - seulement pour ce qui demande une action : notifications « À faire », message ou rappel de l'équipe ; pas
//    pour « Pour info » (candidatures, comptes créés) ;
//  - un navigateur refuse tout son tant qu'on n'a pas touché la page : rien ne joue avant le premier clic ;
//  - onglet caché : le site continue de relever, une fois par minute, tant que le son est activé (demande de Loïc,
//    13/12/2026 : « fais sonner même quand l'onglet est caché ») ; son coupé, il ne relève plus rien en arrière-plan ;
//  - après 1 h sans toucher au site, la session se ferme (ces relevés ne la prolongent pas) : plus de son ;
//  - plusieurs onglets ouverts : un seul joue (verrou de quelques secondes partagé entre onglets).

const CLE_REGLAGE = "be:son-notifs"; // "0" = coupé ; absent ou "1" = activé
const CLE_DERNIER = "be:son-notifs-dernier";
const EVENEMENT = "be:son-notifs";
const ECART_MS = 3000;

export type RelevePrecedent = { ids: ReadonlySet<string>; compte: number };

// Y a-t-il du nouveau depuis le relevé précédent ? Jamais au premier relevé d'une page (precedent = null) : les
// notifications déjà là à l'ouverture ne sonnent pas. Une notification non lue qu'on n'avait pas encore vue, ou un
// compteur de non-lues qui monte, sonne ; marquer « lu » (le compteur baisse) ne sonne pas.
export function aDuNouveau(precedent: RelevePrecedent | null, idsNonLus: readonly string[], compte: number): boolean {
  if (!precedent) return false;
  return compte > precedent.compte || idsNonLus.some((id) => !precedent.ids.has(id));
}

export function sonActif(): boolean {
  try {
    return window.localStorage.getItem(CLE_REGLAGE) !== "0";
  } catch {
    return true;
  }
}

export function reglerSon(actif: boolean) {
  try {
    window.localStorage.setItem(CLE_REGLAGE, actif ? "1" : "0");
  } catch {
    // Mémoire du navigateur indisponible (navigation privée stricte) : le réglage vaut pour la page en cours.
  }
  window.dispatchEvent(new Event(EVENEMENT));
}

// Pour useSyncExternalStore : le bouton suit le réglage, y compris changé dans un autre onglet.
export function suivreReglageSon(prevenir: () => void): () => void {
  window.addEventListener(EVENEMENT, prevenir);
  window.addEventListener("storage", prevenir);
  return () => {
    window.removeEventListener(EVENEMENT, prevenir);
    window.removeEventListener("storage", prevenir);
  };
}

// Faut-il relever maintenant ? Onglet à l'écran : oui. Onglet caché : seulement si le son est activé — c'est pour lui
// qu'on relève alors, personne ne regarde la page.
export function releveUtile(): boolean {
  if (typeof document === "undefined") return false;
  return !document.hidden || sonActif();
}

// Rythme des relevés quand l'onglet est caché : une fois par minute au plus, quel que soit le rythme à l'écran (les
// navigateurs ralentissent de toute façon les minuteries des onglets cachés à ce rythme).
export const RELEVE_CACHE_MS = 60_000;

let contexte: AudioContext | null = null;

function contexteAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (contexte) return contexte;
  const Fabrique = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Fabrique) return null;
  try {
    contexte = new Fabrique();
  } catch {
    contexte = null;
  }
  return contexte;
}

// À appeler une fois par page : au premier toucher ou à la première touche du clavier, le navigateur accepte le son.
export function preparerSon(): () => void {
  const debloquer = () => {
    const ctx = contexteAudio();
    if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", debloquer, { passive: true });
  window.addEventListener("keydown", debloquer, { passive: true });
  return () => {
    window.removeEventListener("pointerdown", debloquer);
    window.removeEventListener("keydown", debloquer);
  };
}

// Deux sons, pour savoir à l'oreille d'où ça vient (demande de Loïc) :
//  - « cloche » : deux notes claires qui montent (la puis mi) — une notification « À faire » ;
//  - « equipe » : trois petites notes plus graves et plus rondes (do, mi, sol) — un message ou un rappel de l'équipe.
export type SorteSon = "cloche" | "equipe";
const MOTIFS: Record<SorteSon, { onde: OscillatorType; notes: { frequence: number; apres: number; duree: number }[] }> = {
  cloche: {
    onde: "sine",
    notes: [
      { frequence: 880, apres: 0, duree: 0.24 },
      { frequence: 1318.51, apres: 0.11, duree: 0.36 },
    ],
  },
  equipe: {
    onde: "triangle",
    notes: [
      { frequence: 523.25, apres: 0, duree: 0.16 },
      { frequence: 659.25, apres: 0.09, duree: 0.16 },
      { frequence: 783.99, apres: 0.18, duree: 0.3 },
    ],
  },
};

function note(ctx: AudioContext, onde: OscillatorType, frequence: number, debut: number, duree: number) {
  const oscillateur = ctx.createOscillator();
  const volume = ctx.createGain();
  oscillateur.type = onde;
  oscillateur.frequency.value = frequence;
  // Attaque très courte puis extinction douce : un tintement, pas un bip.
  volume.gain.setValueAtTime(0.0001, debut);
  volume.gain.exponentialRampToValueAtTime(0.16, debut + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
  oscillateur.connect(volume);
  volume.connect(ctx.destination);
  oscillateur.start(debut);
  oscillateur.stop(debut + duree + 0.02);
}

// Joue le son si le réglage le permet. « essai » : le bouton du panneau, qui joue toujours (pour l'écouter).
export function jouerSonNotif(options?: { essai?: boolean; sorte?: SorteSon }) {
  if (typeof window === "undefined") return;
  if (!options?.essai && !sonActif()) return;
  const ctx = contexteAudio();
  if (!ctx) return;
  if (ctx.state !== "running") {
    // Le navigateur n'a pas encore autorisé le son (page pas encore touchée). Hors essai, on se tait : programmer les
    // notes maintenant les ferait sonner plus tard, au premier clic, sans raison apparente. Et on ne prend pas le
    // verrou ci-dessous : un autre onglet, déjà touché, peut jouer à sa place.
    if (!options?.essai) return;
    void ctx.resume().catch(() => {});
  }
  if (!options?.essai) {
    try {
      const dernier = Number(window.localStorage.getItem(CLE_DERNIER) ?? 0);
      if (Date.now() - dernier < ECART_MS) return;
      window.localStorage.setItem(CLE_DERNIER, String(Date.now()));
    } catch {
      // Sans mémoire du navigateur, pas de verrou entre onglets : on joue.
    }
  }
  const depart = ctx.currentTime + 0.02;
  const motif = MOTIFS[options?.sorte ?? "cloche"];
  for (const n of motif.notes) note(ctx, motif.onde, n.frequence, depart + n.apres, n.duree);
}
