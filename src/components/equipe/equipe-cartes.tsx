"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { AvatarPresence } from "@/components/equipe/avatar-presence";
import { InviteAssistantForm } from "@/components/equipe/invite-assistant-form";
import { revokeAccess, updateAssistantSections } from "@/lib/equipe/actions";
import { APP_SECTIONS, type SectionKey } from "@/lib/auth/sections";
import { libelleSections, type PersonneEquipe } from "@/lib/equipe/regrouper";
import { formatDateShort } from "@/lib/format-date";
import { cn } from "@/lib/cn";

const REFRESH_MS = 30_000;

// L'équipe en cartes : qui est là, sur quels projets, avec quelles sections. Inviter, régler les sections et retirer un
// accès se font dans une fenêtre ou sur la carte, avec une confirmation avant de retirer.
export function EquipeCartes({
  personnes,
  projets,
  peutRevoquer,
}: {
  personnes: PersonneEquipe[];
  projets: { id: string; nom: string }[];
  // Retirer un accès : réservé aux comptes à accès complet.
  peutRevoquer: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [inviter, setInviter] = useState(false);
  const [aRetirer, setARetirer] = useState<string | null>(null);
  const [sections, setSections] = useState<{ personne: PersonneEquipe; choix: string[] | null } | null>(null);

  // La présence se met à jour toute seule.
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  const enLigne = personnes.filter((p) => p.online).length;

  function retirer(invitationId: string) {
    setErreur(null);
    startTransition(async () => {
      try {
        const r = await revokeAccess(invitationId);
        if (r?.error) setErreur(r.error);
        else {
          setARetirer(null);
          router.refresh();
        }
      } catch {
        setErreur("Impossible de retirer cet accès. Réessaie.");
      }
    });
  }

  function basculer(cle: SectionKey) {
    setSections((s) => {
      if (!s) return s;
      const base = s.choix ?? APP_SECTIONS.map((x) => x.key);
      return { ...s, choix: base.includes(cle) ? base.filter((x) => x !== cle) : [...base, cle] };
    });
  }

  function enregistrerSections() {
    if (!sections) return;
    const { personne, choix } = sections;
    // Tout coché = accès complet (les sections ajoutées plus tard au site seront ouvertes aussi).
    const valeur = choix !== null && choix.length >= APP_SECTIONS.length ? null : choix;
    setErreur(null);
    startTransition(async () => {
      try {
        const r = await updateAssistantSections(personne.id, valeur as SectionKey[] | null);
        if (r?.error) setErreur(r.error);
        else {
          setSections(null);
          router.refresh();
        }
      } catch {
        setErreur("Impossible d'enregistrer les sections. Réessaie.");
      }
    });
  }

  return (
    <section className="flex flex-col gap-4" aria-label="L'équipe">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border-strong pb-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-bold text-text">👥 L&apos;équipe</h2>
          <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">{personnes.length}</span>
          <span className="text-sm text-text-muted">
            {enLigne} en ligne en ce moment
          </span>
        </div>
        <Button type="button" onClick={() => setInviter(true)}>
          ＋ Inviter un·e assistant·e
        </Button>
      </div>

      {erreur && !sections && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {personnes.map((p, i) => (
          <article
            key={p.id}
            className="carte-cascade flex flex-col gap-4 rounded-2xl border-2 border-border-strong bg-ink p-5 shadow-sm"
            style={{ "--rang": Math.min(i, 8) } as React.CSSProperties}
          >
            <div className="flex items-center gap-4">
              <AvatarPresence avatarUrl={p.avatarUrl} nom={p.nom} email={p.email} online={p.online} size={56} />
              <div className="min-w-0">
                <h3 className="break-words text-lg font-bold leading-tight text-text">{p.nom || p.email}</h3>
                {p.nom && p.email && <p className="break-all text-sm text-text-muted">{p.email}</p>}
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", p.role === "chef" ? "bg-coral text-ink" : "bg-[#4c3a78] text-white")}>
                    {p.role === "chef" ? "Chef·fe de casting" : "Assistant·e"}
                  </span>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", p.online ? "bg-turquoise text-white" : "bg-ink-raised-2 text-text-muted")}>
                    {p.online ? "● En ligne" : "Hors ligne"}
                  </span>
                </div>
              </div>
            </div>

            {p.role === "chef" ? (
              <p className="text-sm text-text-muted">Accès à tous ses projets et à toutes les sections.</p>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    {p.acces.length > 1 ? `Invité·e sur ${p.acces.length} projets` : "Invité·e sur 1 projet"}
                  </p>
                  <ul className="flex flex-col gap-2">
                    {p.acces.map((a) => (
                      <li key={a.invitationId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-ink-raised px-3 py-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-text">🎬 {a.projetNom}</p>
                          <p className="text-xs text-text-muted">depuis le {formatDateShort(a.depuis)}</p>
                        </div>
                        {peutRevoquer &&
                          (aRetirer === a.invitationId ? (
                            <div className="flex flex-wrap gap-1.5">
                              <Button type="button" variant="danger" taille="petit" disabled={pending} onClick={() => retirer(a.invitationId)}>
                                {pending ? "Retrait…" : "Confirmer le retrait"}
                              </Button>
                              <Button type="button" variant="ghost" taille="petit" disabled={pending} onClick={() => setARetirer(null)}>
                                Annuler
                              </Button>
                            </div>
                          ) : (
                            <Button type="button" variant="ghostDanger" taille="petit" onClick={() => setARetirer(a.invitationId)}>
                              Retirer l&apos;accès
                            </Button>
                          ))}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-sm text-text">
                    🔑 <strong>{libelleSections(p.sections, APP_SECTIONS.length)}</strong>
                  </span>
                  <Button type="button" variant="secondary" taille="petit" onClick={() => { setErreur(null); setSections({ personne: p, choix: p.sections }); }}>
                    Régler les sections
                  </Button>
                </div>
              </>
            )}
          </article>
        ))}
      </div>

      {personnes.length <= 1 && (
        <p className="rounded-2xl border border-border bg-ink-raised px-5 py-4 text-sm text-text-muted">
          Tu travailles seul·e pour l&apos;instant. Invite un·e assistant·e sur un projet : il·elle ne verra que ce projet.
        </p>
      )}

      {inviter && (
        <Modale
          titre="Inviter un·e assistant·e"
          sousTitre="Une invitation par projet. La personne ne voit que les projets où elle est invitée."
          onClose={() => setInviter(false)}
          large
        >
          <InviteAssistantForm projets={projets} />
        </Modale>
      )}

      {sections && (
        <Modale
          titre={`Sections ouvertes à ${sections.personne.nom || sections.personne.email}`}
          sousTitre="Décoche ce que cette personne ne doit pas voir dans le menu. Valable sur tous ses projets."
          onClose={() => setSections(null)}
          bloquee={pending}
        >
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" taille="petit" onClick={() => setSections((s) => s && { ...s, choix: null })}>
              Tout cocher (accès complet)
            </Button>
            <Button type="button" variant="ghost" taille="petit" onClick={() => setSections((s) => s && { ...s, choix: [] })}>
              Tout décocher
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {APP_SECTIONS.map((s) => {
              const coche = sections.choix === null || sections.choix.includes(s.key);
              return (
                <label
                  key={s.key}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-medium",
                    coche ? "border-text bg-ink text-text" : "border-border bg-ink-raised text-text-muted"
                  )}
                >
                  <input type="checkbox" checked={coche} onChange={() => basculer(s.key)} />
                  {s.label}
                  <span className="ml-auto text-xs">{coche ? "Ouverte" : "Fermée"}</span>
                </label>
              );
            })}
          </div>
          {erreur && (
            <p role="alert" className="text-sm text-danger">
              {erreur}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending} onClick={enregistrerSections}>
              {pending ? "Enregistrement…" : `Enregistrer · ${libelleSections(sections.choix, APP_SECTIONS.length)}`}
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setSections(null)}>
              Annuler
            </Button>
          </div>
        </Modale>
      )}
    </section>
  );
}
