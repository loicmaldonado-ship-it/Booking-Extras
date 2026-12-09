"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { enregistrerAssistantAgent, lireAssistantAgent } from "@/lib/agents/assistant-actions";
import { Squelette } from "@/components/ui/squelette";

// « 👤 Assistant·e » à côté de l'agent (fiche, carte Casting) : ouvre une petite fenêtre pour voir ou saisir
// l'assistant·e, mis·e en copie des mails Casting avec l'agent. Chargé au clic (rien de lu tant qu'on n'ouvre pas).
export function AssistantAgentBouton({
  agent,
}: {
  agent: { email: string | null; nom?: string | null; agence?: string | null; telephone?: string | null };
}) {
  const [ouverte, setOuverte] = useState(false);
  const [charge, setCharge] = useState(false);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);
  const [pending, startTransition] = useTransition();

  function ouvrir() {
    setOuverte(true);
    setErreur(null);
    setEnregistre(false);
    setCharge(false);
    if (!agent.email) return setErreur("Ajoute d'abord l'email de l'agent : c'est lui qui met l'assistant·e en copie.");
    startTransition(async () => {
      const res = await lireAssistantAgent(agent.email!);
      if (res.error || !res.assistant) return setErreur(res.error ?? "Impossible de lire l'assistant·e.");
      setNom(res.assistant.nom ?? "");
      setEmail(res.assistant.email ?? "");
      setTelephone(res.assistant.telephone ?? "");
      setCharge(true);
    });
  }

  function enregistrer() {
    setErreur(null);
    startTransition(async () => {
      const res = await enregistrerAssistantAgent({ email: agent.email!, nom: agent.nom, agence: agent.agence, telephone: agent.telephone }, { nom, email, telephone });
      if (res.error) setErreur(res.error);
      else setEnregistre(true);
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" taille="petit" onClick={ouvrir}>
        👤 Assistant·e
      </Button>
      {ouverte && (
        <Modale
          titre="Assistant·e de l'agent"
          sousTitre={`${agent.nom || agent.email || "Agent"} — en copie des mails Casting avec l'agent (jamais des envois Booking)`}
          onClose={() => setOuverte(false)}
          bloquee={pending}
        >
          <div className="flex flex-col gap-3 text-sm">
            {pending && !charge && !erreur && <Squelette n={3} />}
            {erreur && (
              <p role="alert" className="font-medium text-danger">
                {erreur}
              </p>
            )}
            {charge && !enregistre && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Nom">
                    <Input value={nom} onChange={(e) => setNom(e.target.value)} />
                  </Field>
                  <Field label="Email (mis en copie)">
                    <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </Field>
                  <Field label="Téléphone">
                    <Input type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
                  </Field>
                </div>
                <p className="text-text-muted">Valable pour tous les profils de cet agent. Vide les champs pour retirer l&apos;assistant·e.</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={pending} onClick={enregistrer}>
                    {pending ? "Enregistrement…" : "Enregistrer"}
                  </Button>
                  <Button type="button" variant="secondary" disabled={pending} onClick={() => setOuverte(false)}>
                    Annuler
                  </Button>
                </div>
              </>
            )}
            {enregistre && (
              <>
                <p role="status" className="font-medium">
                  ✅ {email.trim() ? `${nom.trim() || email.trim()} sera en copie des prochains mails Casting.` : "Plus d'assistant·e en copie."}
                </p>
                <div>
                  <Button type="button" variant="secondary" onClick={() => setOuverte(false)}>
                    Fermer
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modale>
      )}
    </>
  );
}
