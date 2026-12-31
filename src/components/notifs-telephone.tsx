"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";
import { abonnementActuel, abonner, capacite, montrerIci, type Capacite } from "@/lib/push/appareil-client";
import { activerAppareil, desactiverAppareil, essayerAppareil, reglagesAppareil, reglerAppareil } from "@/lib/push/equipe-actions";
import type { ReglagesAppareil, SorteNotif } from "@/lib/push/equipe-regles";

// « 📱 Sur mon téléphone » (31/12/2026, demande de Loïc) : recevoir les notifications de l'équipe même site fermé.
// S'ouvre depuis le pied du panneau de la cloche ; vaut pour l'appareil sur lequel on le règle.

const CHOIX: { sorte: SorteNotif; titre: string; detail: string }[] = [
  { sorte: "a_faire", titre: "⚡ À faire", detail: "Selftapes reçues, propositions d'agents, avis du réal, retours de la MES, commentaires et tenues." },
  { sorte: "reponses", titre: "💬 Réponses des profils", detail: "Quand un profil répond à un mail. Coupé au départ : il peut y en avoir beaucoup." },
  { sorte: "equipe", titre: "👥 Équipe", detail: "Messages de la discussion, rappels qu'on te confie, et le matin ceux à faire dans la journée." },
];

type Etat = { capacite: Capacite | null; endpoint: string | null; reglages: ReglagesAppareil | null };

export function NotifsTelephone({ onClose }: { onClose: () => void }) {
  const [etat, setEtat] = useState<Etat>({ capacite: null, endpoint: null, reglages: null });
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  useEffect(() => {
    let parti = false;
    async function lire() {
      const c = capacite();
      if (c !== "ok") return { capacite: c, endpoint: null, reglages: null };
      const endpoint = await abonnementActuel();
      const lu = endpoint ? await reglagesAppareil(endpoint) : null;
      return { capacite: c, endpoint, reglages: lu?.reglages ?? null };
    }
    lire()
      .catch((): Etat => ({ capacite: "impossible", endpoint: null, reglages: null }))
      .then((e) => {
        if (!parti) setEtat(e);
      });
    return () => {
      parti = true;
    };
  }, []);

  async function faire(action: () => Promise<{ texte: string; erreur: boolean } | null>) {
    setOccupe(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch {
      setMessage({ texte: "Ça n'a pas marché (connexion coupée ?). Réessaie.", erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  const activer = () =>
    faire(async () => {
      // L'autorisation se demande tout de suite après le clic, avant toute attente : sinon Safari la refuse.
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setEtat((e) => ({ ...e, capacite: "bloquees" }));
        return null;
      }
      if (permission !== "granted") return { texte: "Il faut répondre « Autoriser » à la question du navigateur.", erreur: true };
      const abonnement = await abonner();
      if (!abonnement) return { texte: "Ce navigateur n'a pas pu s'abonner aux notifications.", erreur: true };
      const res = await activerAppareil(abonnement);
      if (res.error || !res.reglages) return { texte: res.error ?? "Activation non enregistrée, réessaie.", erreur: true };
      setEtat({ capacite: "ok", endpoint: abonnement.endpoint, reglages: res.reglages });
      return { texte: "C'est activé. Envoie-toi un essai pour vérifier.", erreur: false };
    });

  const regler = (sorte: SorteNotif) =>
    faire(async () => {
      const { endpoint, reglages } = etat;
      if (!endpoint || !reglages) return null;
      const voulu = !reglages[sorte];
      setEtat((e) => ({ ...e, reglages: { ...reglages, [sorte]: voulu } }));
      const res = await reglerAppareil(endpoint, sorte, voulu);
      if (!res.error) return null;
      setEtat((e) => ({ ...e, reglages }));
      return { texte: res.error, erreur: true };
    });

  const essayer = () =>
    faire(async () => {
      if (!etat.endpoint) return null;
      const res = await essayerAppareil(etat.endpoint);
      if (res.error) return { texte: res.error, erreur: true };
      if (res.local) await montrerIci(res.local);
      return { texte: "Essai envoyé : la notification arrive dans quelques secondes.", erreur: false };
    });

  const desactiver = () =>
    faire(async () => {
      if (!etat.endpoint) return null;
      const res = await desactiverAppareil(etat.endpoint);
      if (res.error) return { texte: res.error, erreur: true };
      setEtat((e) => ({ ...e, reglages: null }));
      return { texte: "Cet appareil ne recevra plus de notifications.", erreur: false };
    });

  const { capacite: c, reglages } = etat;
  return (
    <Modale titre="📱 Notifications sur le téléphone" sousTitre="Même quand le site est fermé" onClose={onClose}>
      <div className="flex flex-col gap-4 text-[15px] leading-relaxed text-text">
        {c === null && <p className="text-text-muted">Un instant…</p>}

        {c === "a_installer" && (
          <div className="flex flex-col gap-2">
            <p className="font-semibold">Sur iPhone et iPad, il faut d&apos;abord installer le site :</p>
            <ol className="flex list-decimal flex-col gap-1.5 pl-6">
              <li>Ouvre bookingextras.fr dans <strong>Safari</strong>.</li>
              <li>Touche <strong>Partager</strong> (le carré avec une flèche vers le haut).</li>
              <li>Choisis <strong>Sur l&apos;écran d&apos;accueil</strong>, puis <strong>Ajouter</strong>.</li>
              <li>Ouvre <strong>Booking Extras</strong> depuis l&apos;écran d&apos;accueil, connecte-toi, puis reviens ici : cloche, <strong>📱 Sur mon téléphone</strong>.</li>
            </ol>
          </div>
        )}
        {c === "bloquees" && (
          <p>
            Les notifications sont <strong>bloquées</strong> pour ce site sur cet appareil. Autorise-les dans les réglages du téléphone
            (Notifications → Booking Extras) ou du navigateur, puis rouvre cette fenêtre.
          </p>
        )}
        {c === "impossible" && <p>Ce navigateur ne permet pas les notifications. Essaie avec Safari sur iPhone, ou Chrome sur Android et sur ordinateur.</p>}
        {c === "pas_reglees" && <p>Les notifications ne sont pas encore réglées sur le serveur du site.</p>}

        {c === "ok" && !reglages && (
          <>
            <p>
              Reçois une notification <strong>sur cet appareil</strong> quand il y a quelque chose à faire ou que l&apos;équipe
              t&apos;écrit. Pour ton téléphone, ouvre cette fenêtre <strong>depuis ton téléphone</strong>.
            </p>
            <Button type="button" onClick={activer} disabled={occupe} className="self-start">
              {occupe ? "Activation…" : "Activer sur cet appareil"}
            </Button>
          </>
        )}

        {c === "ok" && reglages && (
          <>
            <p className="font-semibold">✓ Activées sur cet appareil. Je veux recevoir :</p>
            <ul className="flex flex-col gap-2">
              {CHOIX.map(({ sorte, titre, detail }) => (
                <li key={sorte}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reglages[sorte]}
                    disabled={occupe}
                    onClick={() => regler(sorte)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors",
                      reglages[sorte] ? "border-text bg-ink" : "border-border-strong bg-ink-raised"
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block font-bold">{titre}</span>
                      <span className="block text-sm text-text-muted">{detail}</span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full border-2 px-3 py-1 text-sm font-bold",
                        reglages[sorte] ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink text-text"
                      )}
                    >
                      {reglages[sorte] ? "✓ Oui" : "Non"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" onClick={essayer} disabled={occupe}>
                Envoyer un essai
              </Button>
              <Button type="button" variant="ghost" onClick={desactiver} disabled={occupe}>
                Désactiver sur cet appareil
              </Button>
            </div>
          </>
        )}

        {message && (
          <p role={message.erreur ? "alert" : "status"} className={cn("rounded-xl border-2 px-4 py-2.5 font-semibold", message.erreur ? "border-danger text-danger" : "border-border-strong bg-ink text-text")}>
            {message.erreur ? `⚠️ ${message.texte}` : message.texte}
          </p>
        )}

        {(c === "ok" || c === "a_installer") && (
          <p className="border-t-2 border-border pt-3 text-sm text-text-muted">
            Rien ne sonne de 21 h à 8 h : ce qui arrive la nuit est regroupé à 8 h. Ce que tu as déjà vu sur le site n&apos;est pas envoyé.
            Aucun nom ni message n&apos;apparaît sur l&apos;écran verrouillé. Les candidatures et les comptes créés ne sonnent jamais.
          </p>
        )}
      </div>
    </Modale>
  );
}
