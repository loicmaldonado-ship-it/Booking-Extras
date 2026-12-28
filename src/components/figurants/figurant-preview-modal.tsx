"use client";

import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { EnvoyerEnCasting } from "@/components/figurants/envoyer-en-casting";
import { nomComplet, formatPrenom } from "@/lib/noms";
import { useCallback, useEffect, useLayoutEffect, useState, useTransition } from "react";
import { arriverPhoto, noterDepartPhoto, repartirPhoto } from "@/components/ui/effets";
import { cn } from "@/lib/cn";
import { createPortal } from "react-dom";
import Image from "@/components/ui/image";
import Link from "@/components/ui/lien";
import { Badge } from "@/components/ui/card";
import { ContactIcons } from "@/components/ui/contact-icons";
import { getFigurantPreview, type FigurantPreview } from "@/lib/figurants/preview";
import { statutLabel, statutTone } from "@/lib/bookings/types";
import { formatDateShort, formatDateTime } from "@/lib/format-date";
import { Squelette } from "@/components/ui/squelette";

// Booking de la ligne ouverte depuis la page Bookings : l'aperçu commence par le détail de ce booking.
export type PreviewBookingDuJour = {
  id: string;
  date: string;
  heureConvocation: string | null;
  fonction: string | null;
  cachet: string | null;
  statut: string;
  convocationEnvoyee: boolean;
  convocationEnvoyeeLe: string | null;
  reponseRecue: boolean;
  reponseRecueLe: string | null;
  reponseBooking: boolean;
  notes: string | null;
  numeroCostume: string | null;
  essaiOk: boolean;
  indispoMotif: string | null;
  autresDates: { date: string; statut: string }[];
};

export type PreviewItem = {
  id: string;
  prenom: string;
  nom: string;
  ville: string | null;
  portraitUrl: string | null;
  booking?: PreviewBookingDuJour;
};

function Ligne({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="shrink-0 text-text-muted">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

function Messages({ messages, prenom }: { messages: FigurantPreview["messages"]; prenom: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      {messages.map((m) => (
        <div
          key={m.id}
          className={
            m.sender === "figurant"
              ? "flex flex-col gap-1 rounded-xl border border-coral/40 bg-coral/10 px-3 py-2"
              : "flex flex-col gap-1 rounded-xl border border-border bg-ink px-3 py-2"
          }
        >
          <div className="flex items-center justify-between text-xs text-text-muted">
            <span>
              {m.sender === "staff" ? "Vous" : formatPrenom(prenom)}
              {m.projetLabel ? ` · ${m.projetLabel}` : ""}
            </span>
            <span>{formatDateTime(m.created_at)}</span>
          </div>
          <p className="whitespace-pre-wrap text-sm">{m.corps}</p>
        </div>
      ))}
    </div>
  );
}

// Détail du booking du jour : ce qui est dans la ligne du tableau (connu tout de suite), puis ce que le serveur
// ajoute (envois suivis, pièces jointes, échanges de ce projet).
function BookingDuJour({ booking, data, prenom }: { booking: PreviewBookingDuJour; data: FigurantPreview | null; prenom: string }) {
  const jour = data?.jour;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border-strong bg-ink p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Booking du {formatDateShort(booking.date)}</h3>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Badge tone={statutTone(booking.statut as any)}>{statutLabel(booking.statut as any)}</Badge>
      </div>
      <dl className="flex flex-col gap-1">
        <Ligne label="Convocation">{booking.heureConvocation ? booking.heureConvocation.slice(0, 5).replace(":", "h") : "Heure non renseignée"}</Ligne>
        <Ligne label="Fonction">{booking.fonction || "—"}</Ligne>
        <Ligne label="Cachet">{booking.cachet || "—"}</Ligne>
        <Ligne label="Convocation envoyée">
          {booking.convocationEnvoyee ? `Oui${booking.convocationEnvoyeeLe ? `, le ${formatDateTime(booking.convocationEnvoyeeLe)}` : ""}` : "Non"}
        </Ligne>
        <Ligne label="A répondu">
          {booking.reponseRecue
            ? `Oui${booking.reponseRecueLe ? `, le ${formatDateTime(booking.reponseRecueLe)}` : ""}`
            : booking.reponseBooking
              ? "A accepté le booking"
              : "Pas encore"}
        </Ligne>
        {(booking.numeroCostume || booking.essaiOk) && (
          <Ligne label="Essayage">{[booking.essaiOk ? "Essai OK" : null, booking.numeroCostume ? `Costume ${booking.numeroCostume}` : null].filter(Boolean).join(" · ")}</Ligne>
        )}
        {booking.indispoMotif && <Ligne label="Indisponible">{booking.indispoMotif}</Ligne>}
        {booking.autresDates.length > 0 && (
          <Ligne label="Autres dates sur ce projet">
            {booking.autresDates.map((d) => `${formatDateShort(d.date)} (${statutLabel(d.statut as Parameters<typeof statutLabel>[0])})`).join(", ")}
          </Ligne>
        )}
      </dl>
      {booking.notes && (
        <p className="whitespace-pre-wrap rounded-lg border border-border bg-ink-raised px-3 py-2 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">Note · </span>
          {booking.notes}
        </p>
      )}
      {jour && jour.pieces.length > 0 && (
        <p className="text-sm">
          <span className="text-text-muted">Pièces jointes à la convocation : </span>
          {jour.pieces.map((p) => p.nom).join(", ")}
        </p>
      )}
      {jour && jour.envois.length > 0 && (
        <div className="flex flex-col gap-1">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">Envois suivis</h4>
          {jour.envois.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-ink-raised px-3 py-1.5 text-sm">
              <span className="min-w-0 truncate">
                {e.canal === "texto" ? "💬" : "✉️"} {e.titre}
                {e.envoyeLe ? ` · ${formatDateTime(e.envoyeLe)}` : ""}
              </span>
              {e.erreur ? (
                <Badge tone="danger">Échec</Badge>
              ) : e.accuseLe ? (
                <Badge tone="turquoise">👍 Bien reçu</Badge>
              ) : (
                <Badge>{e.envoyeLe ? "Sans réponse" : "Pas parti"}</Badge>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">Échanges sur ce projet (dont réponses mail)</h4>
        {!jour ? (
          data ? <p className="text-sm text-text-muted">Aucun échange sur ce projet.</p> : <Squelette n={2} />
        ) : jour.messages.length === 0 ? (
          <p className="text-sm text-text-muted">Aucun échange sur ce projet.</p>
        ) : (
          <Messages messages={jour.messages} prenom={prenom} />
        )}
      </div>
      <Link
        href={`/bookings/${booking.id}`}
        className="self-start rounded-full border border-border-strong bg-ink-raised px-3 py-1 text-xs font-medium hover:border-coral hover:text-coral"
      >
        Ouvrir le booking complet →
      </Link>
    </div>
  );
}

// Isolé dans son propre composant, remonté via `key={item.id}` par le
// parent à chaque changement de fiche — un vrai remount réinitialise l'état
// tout seul, pas besoin de remettre data/error à null "à la main" dans un
// effet (ce que react-hooks/set-state-in-effect refuse).
function PreviewBody({ item }: { item: PreviewItem }) {
  const [pending, startTransition] = useTransition();
  const [data, setData] = useState<FigurantPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    startTransition(async () => {
      const result = await getFigurantPreview(item.id, item.booking?.id);
      if ("error" in result) setError(result.error);
      else setData(result);
    });
  }, [item.id, item.booking?.id, startTransition]);

  // Depuis Bookings : les échanges de ce projet sont déjà dans « Booking du jour », on ne les répète pas plus bas.
  const dejaAffiches = new Set((data?.jour?.messages ?? []).map((m) => m.id));
  const autresMessages = (data?.messages ?? []).filter((m) => !dejaAffiches.has(m.id));

  return (
    <>
      {item.booking && <BookingDuJour booking={item.booking} data={data} prenom={item.prenom} />}
      {pending && !data && <Squelette n={4} />}
      {error && <p className="text-sm text-danger">{error}</p>}

      {data && (
        <>
          <ContactIcons telephone={data.telephone} email={data.email} variant="inline" />
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{item.booking ? "Tous ses bookings" : "Bookings"}</h3>
            {data.bookings.length === 0 ? (
              <p className="text-sm text-text-muted">Aucun booking pour l&apos;instant.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {data.bookings.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-ink px-3 py-1.5 text-sm">
                    <span className="truncate">
                      {formatDateShort(b.date)} · {b.projetLabel}
                      {b.fonction ? ` · ${b.fonction}` : ""}
                    </span>
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    <Badge tone={statutTone(b.statut as any)}>{statutLabel(b.statut as any)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
              {item.booking ? "Autres échanges" : "Échanges (dont réponses mail)"}
            </h3>
            {autresMessages.length === 0 ? (
              <p className="text-sm text-text-muted">{item.booking ? "Aucun autre échange." : "Aucun échange pour l'instant."}</p>
            ) : (
              <Messages messages={autresMessages} prenom={item.prenom} />
            )}
          </div>
        </>
      )}
    </>
  );
}

export function PreviewModal({
  items,
  index,
  onIndexChange,
  onClose: fermerFenetre,
  ficheSuffixe = "",
  carte,
}: {
  items: PreviewItem[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  ficheSuffixe?: string;
  // Carte d'où l'aperçu a été ouvert : { profil, repère `data-envol` de sa carte } (dans le Casting, la carte porte
  // l'id de la fiche casting, pas celui du profil).
  carte?: { id: string; envol: string };
}) {
  const hasMultiple = items.length > 1;
  const item = items[index] ?? items[0];
  // Profil suivant / précédent : la fiche glisse depuis le côté de la flèche.
  const [indexVu, setIndexVu] = useState(index);
  const [sens, setSens] = useState<"suivant" | "precedent" | null>(null);
  if (index !== indexVu) {
    setIndexVu(index);
    setSens(index === (indexVu + 1) % items.length ? "suivant" : "precedent");
  }

  // La photo de la carte file jusqu'à celle de l'aperçu à l'ouverture, et retourne à sa carte à la fermeture.
  const idOuvert = item?.id;
  useLayoutEffect(() => {
    if (idOuvert) arriverPhoto(idOuvert);
    // Seulement à l'ouverture : un profil suivant / précédent glisse déjà depuis le côté.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onClose = useCallback(() => {
    if (idOuvert) repartirPhoto(idOuvert, carte && carte.id === idOuvert ? carte.envol : idOuvert);
    fermerFenetre();
  }, [idOuvert, carte, fermerFenetre]);

  const goPrev = useCallback(
    () => onIndexChange((index - 1 + items.length) % items.length),
    [index, items.length, onIndexChange]
  );
  const goNext = useCallback(
    () => onIndexChange((index + 1) % items.length),
    [index, items.length, onIndexChange]
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      // Une fenêtre ouverte depuis l'aperçu (envoi en casting, contacts) se ferme d'abord, seule.
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && hasMultiple) goPrev();
      else if (e.key === "ArrowRight" && hasMultiple) goNext();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, goPrev, goNext, hasMultiple]);

  if (!item) return null;

  return createPortal(
    <div
      className="fond-entree fixed inset-0 z-[999] flex items-center justify-center bg-black/80 p-4"
      onClick={(e) => {
        // Même piège que le lightbox photo : le portail sort du DOM mais pas
        // de l'arbre JSX — sans stopPropagation, le clic referme puis
        // continue vers le <Link> de la carte et déclenche une navigation.
        e.stopPropagation();
        onClose();
      }}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-text/80 text-xl text-white hover:bg-danger"
        aria-label="Fermer"
      >
        ×
      </button>

      {hasMultiple && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-text/80 text-2xl text-white hover:bg-text sm:left-4"
          aria-label="Profil précédent"
        >
          ‹
        </button>
      )}

      <div
        key={item.id}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          sens === "suivant" ? "glisse-depuis-droite" : sens === "precedent" ? "glisse-depuis-gauche" : "fenetre-entree",
          "flex max-h-[85vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-ink-raised p-5"
        )}
      >
        <div className="flex items-center gap-3">
          <div data-photo-fiche={item.id} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-ink-raised-2">
            {item.portraitUrl && <Image src={item.portraitUrl} alt="" fill sizes="64px" className="object-cover" />}
          </div>
          <div className="flex flex-1 flex-col gap-0.5">
            <span className="font-semibold">
              {nomComplet(item)}
            </span>
            <span className="text-xs text-text-muted">{item.ville ?? "—"}</span>
          </div>
          <Link
            href={`/figurants/${item.id}${ficheSuffixe}`}
            onClick={() => noterDepartPhoto(item.id, carte && carte.id === item.id ? carte.envol : item.id)}
            className="shrink-0 text-xs font-medium text-coral hover:underline"
          >
            Fiche complète →
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          <EnvoyerEnCasting key={`casting-${item.id}`} figurantId={item.id} nom={nomComplet(item)} taille="petit" superposee />
          <AjouterContactsMac
            key={`contacts-${item.id}`}
            demande={() => ({ type: "profils", figurantIds: [item.id] })}
            taille="petit"
            superposee
          />
        </div>

        <PreviewBody key={item.id} item={item} />
      </div>

      {hasMultiple && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-text/80 text-2xl text-white hover:bg-text sm:right-4"
          aria-label="Profil suivant"
        >
          ›
        </button>
      )}

      {hasMultiple && (
        <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-text/80 px-3 py-1 text-xs text-white">
          {index + 1} / {items.length}
        </span>
      )}
    </div>,
    document.body
  );
}

// Bouton "aperçu" à poser sur une carte de Base Profils (ou une ligne) —
// ouvre le booking + les échanges du profil sans quitter la page filtrée,
// avec navigation précédent/suivant à travers `items` (la page actuelle
// des résultats, avec ses filtres déjà appliqués).
export function PreviewButton({
  items,
  index,
  className = "flex h-6 w-6 items-center justify-center rounded-full border border-border-strong bg-ink text-xs text-text hover:border-coral/60 hover:text-text",
  ficheSuffixe = "",
  envol,
}: {
  // Repère `data-envol` de la carte qui porte ce bouton, quand ce n'est pas l'id du profil (Casting, Présentiel).
  envol?: string;
  items: PreviewItem[];
  index: number;
  className?: string;
  // Paramètres ajoutés au lien « Fiche complète » (filtres de la liste Base Profils).
  ficheSuffixe?: string;
}) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(index);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setCurrent(index);
          const profil = items[index]?.id;
          if (profil) noterDepartPhoto(profil, envol ?? profil);
          setOpen(true);
        }}
        className={className}
        aria-label="Aperçu"
        title="Aperçu (booking du jour, bookings, échanges)"
      >
        👁️
      </button>
      {open && <PreviewModal items={items} index={current} onIndexChange={setCurrent} onClose={() => setOpen(false)} ficheSuffixe={ficheSuffixe} carte={items[index] ? { id: items[index].id, envol: envol ?? items[index].id } : undefined} />}
    </>
  );
}
