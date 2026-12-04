"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session-timeout";

const AVERTISSEMENT_MS = 5 * 60 * 1000;
const SONDE_MS = 60 * 1000;

// La session de l'équipe est coupée 1 h après la connexion, même en pleine saisie. Ce composant évite de perdre ce
// qui est en cours : il prévient 5 min avant, puis, à l'expiration, demande le mot de passe dans une fenêtre
// par-dessus la page — sans la quitter, donc sans rien effacer de ce qui est écrit dans les formulaires.
export function ReconnexionSession({ email, debut }: { email: string | null; debut: number | null }) {
  const [finA, setFinA] = useState<number>(() => (debut ?? Date.now()) + SESSION_MAX_AGE_SECONDS * 1000);
  const [maintenant, setMaintenant] = useState<number>(() => Date.now());
  const [expiree, setExpiree] = useState(false);
  const [ouverte, setOuverte] = useState(false);

  // Compte à rebours (rafraîchi toutes les 15 s) + sonde du serveur : la vraie durée est contrôlée en base, le cookie
  // de début n'est qu'indicatif. Une session déjà coupée côté serveur se reconnaît à la redirection vers /login.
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

  const restantMs = finA - maintenant;
  const periodeFinie = restantMs <= 0;
  const bloquee = expiree || periodeFinie;
  const bientot = !bloquee && restantMs <= AVERTISSEMENT_MS;

  const surReconnecte = useCallback((nouveauDebut: number) => {
    setFinA(nouveauDebut + SESSION_MAX_AGE_SECONDS * 1000);
    setMaintenant(Date.now());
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
            <strong>Ta session se termine dans {minutes} min.</strong> Reconnecte-toi maintenant : tu restes sur cette
            page, rien de ce que tu as écrit n&apos;est perdu.
          </p>
          <Button type="button" variant="secondary" onClick={() => setOuverte(true)}>
            Me reconnecter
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
  onReconnecte: (debut: number) => void;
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
          onReconnecte(typeof donnees.debut === "number" ? donnees.debut : Date.now());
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
          <p className="text-sm">
            Compte : <strong>{email}</strong>
          </p>
        ) : (
          <div>
            <Label htmlFor="reconnexion-email">Email</Label>
            <Input
              id="reconnexion-email"
              type="email"
              autoComplete="email"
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
          <Link
            href="/auth/forgot-password"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-text underline underline-offset-2"
          >
            Mot de passe oublié ? (nouvel onglet)
          </Link>
        </div>
      </form>
    </Modale>
  );
}
