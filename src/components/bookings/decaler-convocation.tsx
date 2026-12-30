"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";
import { comparerNoms, formatPrenom, nomComplet } from "@/lib/noms";
import { formatHeure } from "@/lib/bookings/convocation";
import { annulerDecalage, decalerConvocation, type DecalageFait } from "@/lib/bookings/decalage-actions";
import {
  DECALAGES_RAPIDES,
  MOT_DECALAGE_MAX,
  calculerDecalage,
  libelleDecalage,
  messageDecalage,
  resumeDecalage,
  texteDecalage,
  type CanalDecalage,
  type ModeDecalage,
  type PersonneDecalage,
} from "@/lib/bookings/decalage-regles";
import { envoyerEnvoiEmail, marquerEnvoiTextos } from "@/lib/messages/envois-actions";
import { mettreEnFileTextos } from "@/lib/textos/actions";
import { telephoneInternational } from "@/lib/textos/telephone";
import { NOM_RACCOURCI } from "@/components/textos/envoyer-textos";

const CHOIX = "border border-border-strong bg-ink px-3 py-2 text-sm font-semibold text-text hover:border-text";
const CHOISI = "border-coral bg-coral text-ink";
const PAQUET = 10;
const liste = (ps: PersonneDecalage[]) => [...ps].sort(comparerNoms).map((p) => nomComplet(p)).join(", ");

type Etape = "choisir" | "envoi" | "iphone" | "panne" | "fait";
type TextoPret = { cle: string; nom: string; telephone: string | null; texte: string; figurantId: string; projetId: string };

// « ⏱ Décaler la convocation » (30/12/2026, Loïc) : la convocation est déjà partie et le plateau décale l'heure. Un
// seul geste change l'heure ET prévient les personnes déjà convoquées, avec « Bien reçu ». Pas de bouton pour changer
// l'heure sans le message : il part forcément avec. Si rien n'a pu partir, la fenêtre reste ouverte et propose de
// réessayer ou de remettre les anciennes heures.
export function DecalerConvocation({
  projetId,
  date,
  dateLongue,
  projetNom,
  signature,
  personnes,
  publicOrigin,
  onVerrou,
}: {
  projetId: string;
  date: string;
  dateLongue: string;
  projetNom: string;
  signature: string;
  personnes: PersonneDecalage[];
  publicOrigin: string;
  // Tant que des heures sont changées sans que le message soit parti, la fenêtre ne se ferme pas.
  onVerrou?: (verrou: boolean) => void;
}) {
  const [minutes, setMinutes] = useState<number | null>(30);
  const [heure, setHeure] = useState("");
  const [canal, setCanal] = useState<CanalDecalage>("email");
  const [mot, setMot] = useState("");
  const [etape, setEtapeBrute] = useState<Etape>("choisir");
  const [fait, setFait] = useState<DecalageFait | null>(null);
  const [textos, setTextos] = useState<TextoPret[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<string[]>([]);
  const [enCours, demarrer] = useTransition();

  function setEtape(e: Etape) {
    setEtapeBrute(e);
    onVerrou?.(e === "envoi" || e === "iphone" || e === "panne");
  }

  const mode: ModeDecalage = minutes === null ? { type: "heure", heure } : { type: "minutes", minutes };
  const calcul = calculerDecalage(personnes.map((p) => ({ id: p.bookingId, heure: p.heure })), mode);
  const nouvelle = new Map(calcul.changements.map((c) => [c.id, c.nouvelle]));
  const changes = personnes.filter((p) => nouvelle.has(p.bookingId));
  const convoques = changes.filter((p) => p.convoque && p.figurantId);
  const pasConvoques = changes.length - convoques.length;
  const contact = (p: PersonneDecalage) => (canal === "texto" ? telephoneInternational(p.telephone) : p.email);
  const sansContact = convoques.filter((p) => !contact(p));
  const joignables = convoques.length - sansContact.length;
  const message = messageDecalage({ dateLongue, mode, mot });
  const exemple = convoques.find((p) => contact(p)) ?? convoques[0] ?? null;
  const texteDe = (p: PersonneDecalage, corps: string, h: string, lien: string) =>
    texteDecalage(corps, { prenom: formatPrenom(p.prenom), projet: projetNom, heure: formatHeure(h), signature }, lien);
  // Tout le monde est convoqué mais personne n'est joignable par ce canal : on ne décale pas sans pouvoir prévenir.
  const bloque = !!calcul.erreur || changes.length === 0 || (convoques.length > 0 && joignables === 0);

  function phrasesBilan(f: DecalageFait, partis: number, echecs: PersonneDecalage[]): string[] {
    const n = f.changements.length;
    return [
      `✓ Heure changée pour ${n} personne${n > 1 ? "s" : ""}.`,
      f.aPrevenir.length === 0
        ? "Personne n'était encore convoqué : aucun message à envoyer, la nouvelle heure sera dans leur convocation."
        : `${canal === "texto" ? "📱 Texto" : "✉️ Mail"} parti à ${partis} personne${partis > 1 ? "s" : ""} sur ${f.aPrevenir.length} déjà convoquée${f.aPrevenir.length > 1 ? "s" : ""}. Le suivi « Bien reçu » est dans l'onglet 💬 Messages de la journée.`,
      ...(echecs.length > 0 ? [`⚠️ Pas prévenu·es, à joindre autrement : ${echecs.map((p) => `${nomComplet(p)}${p.telephone ? ` (${p.telephone})` : ""}`).join(", ")}.`] : []),
      ...(f.sansHeure > 0 ? [`${f.sansHeure} sans heure de convocation : rien n'a changé pour ${f.sansHeure > 1 ? "eux" : "cette personne"}.`] : []),
    ];
  }

  async function envoyerMails(f: DecalageFait) {
    const parBooking = new Map(personnes.map((p) => [p.bookingId, p]));
    const heureDe = new Map(f.changements.map((c) => [c.bookingId, c.nouvelle]));
    const items = f.aPrevenir.map((d) => {
      const p = parBooking.get(d.bookingId)!;
      return {
        destinataireId: d.destinataireId,
        figurantId: d.figurantId,
        bookingId: d.bookingId,
        email: p.email,
        sujet: f.sujet,
        corps: texteDe(p, f.corps, heureDe.get(d.bookingId)!, `${publicOrigin}/recu/${d.token}`),
      };
    });
    let envoyes = 0;
    let arret: string | null = null;
    for (let i = 0; i < items.length && !arret; i += PAQUET) {
      const res = await envoyerEnvoiEmail(f.envoiId!, items.slice(i, i + PAQUET));
      envoyes += res.envoyes;
      arret = res.error ?? null;
    }
    if (envoyes === 0) {
      setErreur(arret ?? "Aucun mail n'est parti (boîte mail du projet à vérifier, ou personne n'a d'email).");
      setEtape("panne");
      return;
    }
    // Ceux qui n'ont pas reçu : pas d'email, ou envoi refusé — nommés pour être joints autrement.
    const echecs = envoyes === items.length ? [] : items.filter((it) => !it.email).map((it) => parBooking.get(it.bookingId)!);
    setBilan([
      ...phrasesBilan(f, envoyes, echecs),
      ...(envoyes < items.length - echecs.length ? [`⚠️ ${items.length - echecs.length - envoyes} mail(s) en échec : ouvre la bulle du message dans 💬 Messages pour voir qui, et relancer.`] : []),
    ]);
    setEtape("fait");
  }

  function preparerTextos(f: DecalageFait): TextoPret[] {
    const parBooking = new Map(personnes.map((p) => [p.bookingId, p]));
    const heureDe = new Map(f.changements.map((c) => [c.bookingId, c.nouvelle]));
    return f.aPrevenir.map((d) => {
      const p = parBooking.get(d.bookingId)!;
      return {
        cle: d.destinataireId,
        nom: nomComplet(p),
        telephone: p.telephone,
        texte: texteDe(p, f.corps, heureDe.get(d.bookingId)!, `${publicOrigin}/recu/${d.token}`),
        figurantId: d.figurantId,
        projetId,
      };
    });
  }

  async function textosPartis(f: DecalageFait, prets: TextoPret[]) {
    const joints = prets.filter((t) => telephoneInternational(t.telephone));
    const suivi = await marquerEnvoiTextos(f.envoiId!, joints.map((t) => t.cle));
    const parFigurant = new Map(personnes.map((p) => [p.figurantId, p]));
    const echecs = prets.filter((t) => !telephoneInternational(t.telephone)).map((t) => parFigurant.get(t.figurantId)!);
    setBilan([...phrasesBilan(f, joints.length, echecs), ...(suivi.error ? [`⚠️ ${suivi.error}`] : [])]);
    setEtape("fait");
  }

  async function envoyerTextosMac(f: DecalageFait, prets: TextoPret[]) {
    const res = await mettreEnFileTextos(prets);
    if (res.error || res.enFile === 0) {
      setErreur(res.error ?? "Aucun texto n'a pu être mis en file (numéros à vérifier).");
      setEtape("panne");
      return;
    }
    await textosPartis(f, prets);
  }

  // Le geste unique : heures + message. `via` : comment partent les textos.
  function lancer(via: "mail" | "mac" | "iphone") {
    setErreur(null);
    demarrer(async () => {
      const res = await decalerConvocation({ projetId, date, bookingIds: changes.map((p) => p.bookingId), mode, canal, mot: mot.trim() || null });
      if (res.error || !res.fait) {
        setErreur(res.error ?? "Décalage impossible.");
        return;
      }
      const f = res.fait;
      setFait(f);
      if (f.aPrevenir.length === 0) {
        setBilan(phrasesBilan(f, 0, []));
        setEtape("fait");
        return;
      }
      setEtape("envoi");
      if (via === "mail") return envoyerMails(f);
      const prets = preparerTextos(f);
      setTextos(prets);
      if (via === "mac") return envoyerTextosMac(f, prets);
      // iPhone : le presse-papiers exige un clic direct — un bouton lance le raccourci à l'étape suivante.
      setEtape("iphone");
    });
  }

  function reessayer() {
    if (!fait) return;
    setErreur(null);
    demarrer(async () => {
      setEtape("envoi");
      if (canal === "email") return envoyerMails(fait);
      return envoyerTextosMac(fait, textos.length > 0 ? textos : preparerTextos(fait));
    });
  }

  function lancerIphone() {
    if (!fait) return;
    const messages = textos
      .map((t) => ({ tel: telephoneInternational(t.telephone), texte: t.texte }))
      .filter((t): t is { tel: string; texte: string } => !!t.tel);
    navigator.clipboard
      .writeText(JSON.stringify({ messages }))
      .then(() => {
        window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(NOM_RACCOURCI)}`;
        demarrer(() => textosPartis(fait, textos));
      })
      .catch(() => setErreur("Impossible de copier la liste sur cet appareil : réessaie, ou remets les anciennes heures."));
  }

  function revenirEnArriere() {
    if (!fait) return;
    demarrer(async () => {
      const res = await annulerDecalage({ projetId, date, envoiId: fait.envoiId, anciennes: fait.changements.map((c) => ({ bookingId: c.bookingId, heure: c.ancienne })) });
      if (res.error) {
        setErreur(res.error);
        return;
      }
      setFait(null);
      setErreur(null);
      setBilan(["↩️ Les anciennes heures sont remises. Rien n'a été envoyé."]);
      setEtape("fait");
    });
  }

  if (etape === "fait") {
    return (
      <div role="status" className="flex flex-col gap-2">
        {bilan.map((l) => (
          <p key={l} className="text-sm font-semibold text-text">
            {l}
          </p>
        ))}
      </div>
    );
  }

  if (etape === "envoi") {
    return (
      <p role="status" className="text-sm font-semibold text-text">
        Les heures sont changées. Envoi du message en cours… ne ferme pas cette fenêtre.
      </p>
    );
  }

  if (etape === "panne" || etape === "iphone") {
    return (
      <div className="flex flex-col gap-3">
        {etape === "panne" ? (
          <p role="alert" className="rounded-xl border-2 border-text bg-ink p-3 text-sm font-bold text-text">
            ⚠️ Les heures sont changées, mais le message n&apos;est pas parti : personne n&apos;est prévenu.
            {erreur ? ` ${erreur}` : ""}
          </p>
        ) : (
          <p className="text-sm font-semibold text-text">
            Les heures sont changées. Dernier geste : lance l&apos;envoi des {textos.filter((t) => telephoneInternational(t.telephone)).length} textos
            depuis ton iPhone.
            {erreur ? ` ⚠️ ${erreur}` : ""}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {etape === "iphone" ? (
            <Button type="button" disabled={enCours} onClick={lancerIphone}>
              📱 Lancer l&apos;envoi des textos
            </Button>
          ) : (
            <Button type="button" disabled={enCours} onClick={reessayer}>
              🔁 Réessayer l&apos;envoi
            </Button>
          )}
          <Button type="button" variant="secondary" disabled={enCours} onClick={revenirEnArriere}>
            ↩️ Remettre les anciennes heures
          </Button>
        </div>
        <p className="text-sm text-text">Cette fenêtre reste ouverte tant que le message n&apos;est pas parti ou que les anciennes heures ne sont pas remises.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-text">De combien ?</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Décalage">
          {DECALAGES_RAPIDES.map((m) => (
            <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={cn(CHOIX, minutes === m && CHOISI)}>
              {libelleDecalage(m)}
            </button>
          ))}
          <button type="button" aria-pressed={minutes === null} onClick={() => setMinutes(null)} className={cn(CHOIX, minutes === null && CHOISI)}>
            Une heure précise
          </button>
        </div>
        {minutes === null && (
          <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-text">
            Nouvelle heure pour tout le monde
            <Input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="!w-36" />
          </label>
        )}
      </div>

      {calcul.erreur ? (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {calcul.erreur}
        </p>
      ) : changes.length === 0 ? (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ Aucune heure à changer : personne n&apos;a d&apos;heure de convocation, ou tout le monde est déjà à cette heure.
        </p>
      ) : (
        <div className="flex flex-col gap-1 rounded-xl border border-border-strong bg-ink p-3 text-sm text-text">
          {resumeDecalage(calcul.changements).map((l) => (
            <p key={l} className="font-bold">
              {l}
            </p>
          ))}
          {convoques.length > 0 && (
            <p>
              📨 {convoques.length} déjà convoqué·e{convoques.length > 1 ? "s" : ""} : le message part avec le changement d&apos;heure.
            </p>
          )}
          {pasConvoques > 0 && (
            <p>
              {pasConvoques} pas encore convoqué·e{pasConvoques > 1 ? "s" : ""} : l&apos;heure change, sans message (elle sera dans la convocation).
            </p>
          )}
          {calcul.sansHeure.length > 0 && (
            <p>
              {calcul.sansHeure.length} sans heure de convocation : rien ne change pour {calcul.sansHeure.length > 1 ? "eux" : "cette personne"}.
            </p>
          )}
        </div>
      )}

      {convoques.length > 0 && (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-text">Prévenir par</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Canal du message">
              <button type="button" aria-pressed={canal === "email"} onClick={() => setCanal("email")} className={cn(CHOIX, canal === "email" && CHOISI)}>
                ✉️ Mail
              </button>
              <button type="button" aria-pressed={canal === "texto"} onClick={() => setCanal("texto")} className={cn(CHOIX, canal === "texto" && CHOISI)}>
                📱 Texto
              </button>
            </div>
            {sansContact.length > 0 && (
              <p role="alert" className="text-sm font-semibold text-text">
                ⚠️ {sansContact.length} sans {canal === "texto" ? "numéro de portable" : "email"}, à prévenir autrement : {liste(sansContact)}.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="mot-decalage" className="text-sm font-semibold text-text">
              Un mot à ajouter (facultatif)
            </label>
            <Textarea id="mot-decalage" value={mot} maxLength={MOT_DECALAGE_MAX} onChange={(e) => setMot(e.target.value)} placeholder="Ex. : le tournage a pris du retard, désolés pour ce changement tardif." className="min-h-14" />
          </div>
          {exemple && !calcul.erreur && (
            <div className="rounded-xl border border-border-strong bg-ink p-3">
              <p className="text-xs font-semibold text-text-muted">Le message que recevra {nomComplet(exemple)} :</p>
              {canal === "email" && <p className="mt-1 text-sm font-bold text-text">{message.sujet}</p>}
              <p className="mt-2 whitespace-pre-wrap text-sm text-text">
                {texteDe(exemple, message.corps, nouvelle.get(exemple.bookingId)!, "(son lien « Bien reçu »)")}
              </p>
            </div>
          )}
        </>
      )}

      {erreur && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {erreur}
        </p>
      )}
      {convoques.length > 0 && joignables === 0 && !calcul.erreur && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ Personne n&apos;est joignable par {canal === "texto" ? "texto" : "mail"} : choisis l&apos;autre canal pour pouvoir prévenir.
        </p>
      )}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {convoques.length === 0 ? (
            <Button type="button" disabled={enCours || bloque} onClick={() => lancer("mail")}>
              {enCours ? "Changement…" : `⏱ Changer l'heure de ${changes.length} personne${changes.length > 1 ? "s" : ""}`}
            </Button>
          ) : canal === "email" ? (
            <Button type="button" disabled={enCours || bloque} onClick={() => lancer("mail")}>
              {enCours ? "Envoi…" : `⏱ Décaler et prévenir ${joignables} personne${joignables > 1 ? "s" : ""} par mail`}
            </Button>
          ) : (
            <>
              <Button type="button" disabled={enCours || bloque} onClick={() => lancer("mac")}>
                {enCours ? "Envoi…" : `💻 Décaler et prévenir ${joignables} personne${joignables > 1 ? "s" : ""} depuis mon Mac`}
              </Button>
              <Button type="button" variant="secondary" disabled={enCours || bloque} onClick={() => lancer("iphone")}>
                📱 Depuis mon iPhone
              </Button>
            </>
          )}
        </div>
        {convoques.length > 0 && (
          <p className="text-sm text-text">L&apos;heure et le message partent ensemble : pas de changement d&apos;heure sans prévenir les personnes déjà convoquées.</p>
        )}
      </div>
    </div>
  );
}

// Le bouton de l'en-tête d'une journée : décale tout le monde d'un coup.
export function BoutonDecalerConvocation(props: Omit<Parameters<typeof DecalerConvocation>[0], "onVerrou">) {
  const [ouverte, setOuverte] = useState(false);
  const [verrou, setVerrou] = useState(false);
  const n = props.personnes.length;
  if (n === 0) return null;
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOuverte(true)}>
        ⏱ Décaler la convocation
      </Button>
      {ouverte && (
        <Modale titre="⏱ Décaler la convocation" sousTitre={`${props.dateLongue} · ${n} personne${n > 1 ? "s" : ""}`} large bloquee={verrou} onClose={() => setOuverte(false)}>
          <DecalerConvocation {...props} onVerrou={setVerrou} />
        </Modale>
      )}
    </>
  );
}
