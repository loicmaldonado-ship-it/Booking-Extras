"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { MyEmailPanel } from "@/components/equipe/my-email-panel";
import { MyEmailTemplatesPanel } from "@/components/equipe/my-email-templates-panel";

// Réglages des mails de la page Équipe : deux tuiles qui disent où on en est, le formulaire s'ouvre dans une fenêtre
// (ils occupaient deux écrans entiers avant la liste de l'équipe).
export function ReglagesMails({
  gmailUser,
  espacePerso,
  magicLink,
}: {
  gmailUser: string | null;
  espacePerso: string | null;
  magicLink: string | null;
}) {
  const [ouvert, setOuvert] = useState<"boite" | "textes" | null>(null);
  const nbTextes = [espacePerso, magicLink].filter((t) => t && t.trim()).length;
  const tuile = "flex flex-col gap-3 rounded-2xl border-2 border-border-strong bg-ink p-5 shadow-sm";

  return (
    <section className="flex flex-col gap-4" aria-label="Réglages des mails">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-border-strong pb-2">
        <h2 className="text-xl font-bold text-text">✉️ Réglages des mails</h2>
        <span className="text-sm text-text-muted">facultatifs</span>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className={tuile}>
          <div>
            <h3 className="text-lg font-bold text-text">Ta boîte d&apos;envoi Gmail</h3>
            <p className="mt-1 text-sm text-text-muted">
              Les messages de tes projets (convocations, casting, essayages…) partent de ton adresse au lieu de la boîte
              partagée.
            </p>
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
            {gmailUser ? (
              <span className="break-all rounded-full bg-turquoise px-3 py-1 text-xs font-bold text-white">✓ Réglée : {gmailUser}</span>
            ) : (
              <span className="rounded-full bg-ink-raised-2 px-3 py-1 text-xs font-bold text-text">Pas réglée : boîte partagée</span>
            )}
            <Button type="button" variant="secondary" onClick={() => setOuvert("boite")}>
              {gmailUser ? "Modifier" : "Régler ma boîte"}
            </Button>
          </div>
        </div>
        <div className={tuile}>
          <div>
            <h3 className="text-lg font-bold text-text">Mails automatiques</h3>
            <p className="mt-1 text-sm text-text-muted">
              Le texte envoyé pour l&apos;activation de l&apos;espace personnel et le renvoi du lien de connexion.
            </p>
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
            {nbTextes > 0 ? (
              <span className="rounded-full bg-turquoise px-3 py-1 text-xs font-bold text-white">
                ✓ {nbTextes} texte{nbTextes > 1 ? "s" : ""} personnalisé{nbTextes > 1 ? "s" : ""} sur 2
              </span>
            ) : (
              <span className="rounded-full bg-ink-raised-2 px-3 py-1 text-xs font-bold text-text">Textes par défaut</span>
            )}
            <Button type="button" variant="secondary" onClick={() => setOuvert("textes")}>
              {nbTextes > 0 ? "Modifier" : "Personnaliser"}
            </Button>
          </div>
        </div>
      </div>

      {ouvert === "boite" && (
        <Modale titre="Ta boîte d'envoi Gmail" onClose={() => setOuvert(null)} large>
          <MyEmailPanel gmailUser={gmailUser} />
        </Modale>
      )}
      {ouvert === "textes" && (
        <Modale titre="Mails automatiques" onClose={() => setOuvert(null)} large>
          <MyEmailTemplatesPanel espacePerso={espacePerso} magicLink={magicLink} />
        </Modale>
      )}
    </section>
  );
}
