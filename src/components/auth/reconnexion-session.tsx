"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session-timeout";

const AVERTISSEMENT_MS = 5 * 60 * 1000;
const SONDE_MS = 60 * 1000;
// Une activité est signalée au serveur au plus toutes les 2 min (la base garde la session tant que la dernière
// activité date de moins d'1 h). Partagé entre les onglets : une activité dans l'un garde l'autre ouvert.
const SIGNALEMENT_MS = 2 * 60 * 1000;
const CLE_ACTIVITE = "be_derniere_activite";
const CLE_SIGNALEMENT = "be_dernier_signalement";
const EVENEMENTS_ACTIVITE = ["pointerdown", "keydown", "wheel", "touchstart", "input", "scroll"] as const;

function lireNombre(cle: string): number {
  try {
    return Number(window.localStorage.getItem(cle)) || 0;
  } catch {
    return 0;
  }
}
function ecrireNombre(cle: string, valeur: number) {
  try {
    window.localStorage.setItem(cle, String(valeur));
  } catch {
    // stockage indisponible (navigation privée) : l'onglet compte seul
  }
}

// La session de l'équipe est coupée après 1 h SANS ACTIVITÉ (07/12/2026, demande de Mathieu ; avant : 1 h après la
// connexion). Ce composant signale l'activité (clic, frappe, défilement) au serveur, prévient 5 min avant la coupure
// si personne ne bouge, puis, à l'expiration, demande le mot de passe dans une fenêtre par-dessus la page — sans la
// quitter, donc sans rien effacer de ce qui est écrit dans les formulaires.
export function ReconnexionSession({ email }: { email: string | null }) {
  const [derniereActivite, setDerniereActivite] = useState<number>(() => Date.now());
  const [maintenant, setMaintenant] = useState<number>(() => Date.now());
  const [expiree, setExpiree] = useState(false);
  const [ouverte, setOuverte] = useState(false);
  const expireeRef = useRef(false);
  useEffect(() => {
    expireeRef.current = expiree;
  }, [expiree]);

  // Activité : mémorisée (et partagée entre onglets), signalée au serveur au plus toutes les 2 min.
  useEffect(() => {
    let derniereMaj = 0;
    async function signaler(t: number) {
      if (expireeRef.current || t - lireNombre(CLE_SIGNALEMENT) < SIGNALEMENT_MS) return;
      ecrireNombre(CLE_SIGNALEMENT, t);
      try {
        const reponse = await fetch("/api/session", { method: "POST", cache: "no-store", redirect: "manual", credentials: "same-origin" });
        if (reponse.type === "opaqueredirect" || reponse.status === 401) setExpiree(true);
        else if (!reponse.ok) ecrireNombre(CLE_SIGNALEMENT, 0); // erreur passagère : nouvel essai à la prochaine activité
      } catch {
        // réseau coupé : on réessaiera à la prochaine activité
        ecrireNombre(CLE_SIGNALEMENT, 0);
      }
    }
    function surActivite() {
      const t = Date.now();
      ecrireNombre(CLE_ACTIVITE, t);
      // Pas de rendu à chaque mouvement : l'état ne bouge qu'une fois toutes les 15 s au plus.
      if (t - derniereMaj > 15 * 1000) {
        derniereMaj = t;
        setDerniereActivite(t);
        setMaintenant(t);
      }
      void signaler(t);
    }
    function surAutreOnglet(e: StorageEvent) {
      if (e.key === CLE_ACTIVITE && e.newValue) setDerniereActivite((d) => Math.max(d, Number(e.newValue) || 0));
    }
    surActivite(); // arriver sur une page est une activité
    for (const nom of EVENEMENTS_ACTIVITE) window.addEventListener(nom, surActivite, { passive: true, capture: true });
    window.addEventListener("storage", surAutreOnglet);
    return () => {
      for (const nom of EVENEMENTS_ACTIVITE) window.removeEventListener(nom, surActivite, { capture: true });
      window.removeEventListener("storage", surAutreOnglet);
    };
  }, []);

  // Compte à rebours (rafraîchi toutes les 15 s) + sonde du serveur : la vraie durée est contrôlée en base. Une
  // session déjà coupée côté serveur se reconnaît à la redirection vers /login. La sonde ne compte pas comme activité.
  useEffect(() => {
    if (expiree) return;
    let arrete = false;
    async function sonder() {
      try {
        const reponse = await fetch("/api/session", { cache: "no-store", redirect: "manual", credentials: "same-origin" });
        if (!arrete && reponse.type === "opaqueredirect") setExpiree(true);
      } catch {
        // réseau coupé : nouvel essai au tour suivant
      }
    }
    function tic() {
      setMaintenant(Date.now());
      setDerniereActivite((d) => Math.max(d, lireNombre(CLE_ACTIVITE)));
    }
    function auRetour() {
      if (document.visibilityState !== "visible") return;
      tic();
      void sonder();
    }
    const horloge = setInterval(tic, 15 * 1000);
    const sonde = setInterval(() => {
      if (document.visibilityState === "visible") void sonder();
    }, SONDE_MS);
    document.addEventListener("visibilitychange", auRetour);
    window.addEventListener("focus", auRetour);
    window.addEventListener("online", auRetour);
    return () => {
      arrete = true;
      clearInterval(horloge);
      clearInterval(sonde);
      document.removeEventListener("visibilitychange", auRetour);
      window.removeEventListener("focus", auRetour);
      window.removeEventListener("online", auRetour);
    };
  }, [expiree]);

  const finA = derniereActivite + SESSION_MAX_AGE_SECONDS * 1000;
  const restantMs = finA - maintenant;
  const periodeFinie = restantMs <= 0;
  const bloquee = expiree || periodeFinie;
  const bientot = !bloquee && restantMs <= AVERTISSEMENT_MS;

  const surReconnecte = useCallback(() => {
    const t = Date.now();
    ecrireNombre(CLE_ACTIVITE, t);
    ecrireNombre(CLE_SIGNALEMENT, t);
    setDerniereActivite(t);
    setMaintenant(t);
    setExpiree(false);
    setOuverte(false);
  }, []);

  if (!bientot && !bloquee) return null;

  const minutes = Math.max(1, Math.ceil(restantMs / 60000));
  return (
    <>
      {bientot && !ouverte && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-border-strong bg-ink-raised px-6 py-3 text-sm md:px-10 print:hidden"
        >
          <p>
            <strong>Sans activité, ta session se termine dans {minutes} min.</strong> Clique n&apos;importe où pour la
            garder ouverte.
          </p>
          <Button type="button" variant="secondary" onClick={() => setMaintenant(Date.now())}>
            Je suis là
          </Button>
        </div>
      )}
      {(bloquee || ouverte) && (
        <FenetreReconnexion
          email={email}
          bloquee={bloquee}
          onFermer={() => setOuverte(false)}
          onReconnecte={surReconnecte}
        />
      )}
    </>
  );
}

function FenetreReconnexion({
  email,
  bloquee,
  onFermer,
  onReconnecte,
}: {
  email: string | null;
  bloquee: boolean;
  onFermer: () => void;
  onReconnecte: () => void;
}) {
  const [adresse, setAdresse] = useState(email ?? "");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => {
    champ.current?.focus();
  }, []);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (envoi) return;
    setEnvoi(true);
    setErreur(null);
    try {
      // Si la session venait juste d'être coupée, la première requête peut être renvoyée vers /login (le middleware
      // ferme alors définitivement l'ancienne session) : un second essai passe.
      for (let essai = 0; essai < 2; essai++) {
        const reponse = await fetch("/auth/reconnecter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          redirect: "manual",
          body: JSON.stringify({ email: adresse, password: motDePasse }),
        });
        if (reponse.type === "opaqueredirect") continue;
        const donnees = (await reponse.json().catch(() => ({}))) as { ok?: boolean; debut?: number; error?: string };
        if (reponse.ok && donnees.ok) {
          setMotDePasse("");
          onReconnecte();
          return;
        }
        setErreur(donnees.error ?? "Reconnexion impossible. Réessaie.");
        return;
      }
      setErreur("Reconnexion impossible. Réessaie.");
    } catch {
      setErreur("Pas de connexion à internet. Réessaie dans un instant.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Modale
      titre={bloquee ? "Ta session a expiré" : "Se reconnecter"}
      sousTitre="Retape ton mot de passe pour continuer. Tu restes sur cette page : ce que tu as écrit est conservé."
      onClose={onFermer}
      bloquee={bloquee || envoi}
    >
      <form onSubmit={envoyer} className="flex flex-col gap-3">
        {email ? (
          <>
            <p className="text-sm">
              Compte : <strong>{email}</strong>
            </p>
            {/* Identifiant présent dans le formulaire (invisible) : sans lui, le trousseau / Touch ID
                ne sait pas quel compte proposer et ne remplit pas le mot de passe d'un geste. */}
            <input
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              readOnly
              tabIndex={-1}
              aria-hidden="true"
              className="sr-only"
            />
          </>
        ) : (
          <div>
            <Label htmlFor="reconnexion-email">Email</Label>
            <Input
              id="reconnexion-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={adresse}
              onChange={(e) => setAdresse(e.target.value)}
            />
          </div>
        )}
        <div>
          <Label htmlFor="reconnexion-mdp">Mot de passe</Label>
          <Input
            id="reconnexion-mdp"
            name="password"
            ref={champ}
            type="password"
            autoComplete="current-password"
            required
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
          />
        </div>
        {erreur && (
          <p role="alert" className="text-sm text-danger">
            {erreur}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={envoi || !motDePasse || !adresse}>
            {envoi ? "Connexion..." : "Me reconnecter"}
          </Button>
          <ButtonLink variant="ghost" taille="petit" className="self-start"
            href="/auth/forgot-password"
            target="_blank"
            rel="noopener noreferrer"
          >
            Mot de passe oublié ? (nouvel onglet)
          </ButtonLink>
        </div>
      </form>
    </Modale>
  );
}
