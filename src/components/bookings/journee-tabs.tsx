"use client";

import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { AnchorButton, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { BookingsTable, type Row, type MessageRow } from "@/components/bookings/bookings-table";
import { EssayagesPanel, type EssayageRow, type BookedFigurant } from "@/components/bookings/essayages-panel";
import { CovoiturageBoard, type CovoiturageRow } from "@/components/bookings/covoiturage-board";
import { ExportMyroleButtons } from "@/components/bookings/export-myrole-buttons";
import { BesoinsPanel } from "@/components/bookings/besoins-panel";
import type { PieceJointe } from "@/lib/pieces/types";
import { ConvocationSettingsPanel } from "@/components/bookings/convocation-settings-panel";
import { PartageJourneeButton } from "@/components/partage/partage-journee-button";
import { TenuesJournee } from "@/components/tenues/tenues-journee";
import { MessagesJournee } from "@/components/messages/messages-journee";
import type { EnvoiJournee } from "@/lib/messages/envois";
import type { MessageTemplate } from "@/lib/templates/types";
import type { JourneeBesoin } from "@/lib/bookings/besoins";
import type { ConvocationSettings } from "@/lib/bookings/convocation";
import type { InboxReply } from "@/lib/email/inbox";
import type { ProjetIndemnite } from "@/lib/indemnites/types";
import type { BaremeMajoration } from "@/lib/bareme/types";

const TABS = [
  { value: "bookings", label: "📋 Bookings" },
  { value: "essayage", label: "👗 Essayage" },
  { value: "tenues", label: "🧥 Tenues" },
  { value: "covoiturage", label: "🚗 Covoiturage" },
  { value: "messages", label: "💬 Messages" },
  { value: "documents", label: "📄 Documents" },
] as const;

type Tab = (typeof TABS)[number]["value"];

export function JourneeTabs({
  ongletInitial,
  bookings,
  canExport = false,
  templates,
  essayageFigurants,
  essayages,
  covoiturageRows,
  projetId,
  fonctionsProjet,
  date,
  besoins,
  journeeId,
  piecesConvocation,
  piecesModeles,
  totalRequis,
  journeeLieu,
  projetLieu,
  convocationSettings,
  initialReplies,
  messagesByFigurant,
  journeePartage,
  publicOrigin,
  covoiturageTarifBase,
  covoiturageTarifPassager,
  autresDates,
  projetIndemnites,
  baremeMajorations,
  envois = [],
  lienTenues = null,
}: {
  // Onglet ouvert à l'arrivée (lien « Messages du jour » de Candidatures, notification de tenues).
  ongletInitial?: "messages" | "tenues";
  bookings: Row[];
  canExport?: boolean;
  templates: MessageTemplate[];
  essayageFigurants: BookedFigurant[];
  essayages: EssayageRow[];
  covoiturageRows: CovoiturageRow[];
  projetId: string;
  fonctionsProjet: string[];
  date: string;
  besoins: JourneeBesoin[];
  journeeId: string | null;
  piecesConvocation: PieceJointe[];
  piecesModeles: Record<string, PieceJointe[]>;
  totalRequis: number | null;
  journeeLieu: string | null;
  projetLieu: string | null;
  convocationSettings: ConvocationSettings;
  initialReplies: InboxReply[];
  messagesByFigurant: Record<string, MessageRow[]>;
  journeePartage: { token: string; showContacts: boolean } | null;
  publicOrigin: string;
  covoiturageTarifBase?: number;
  covoiturageTarifPassager?: number;
  autresDates?: string[];
  projetIndemnites?: ProjetIndemnite[];
  baremeMajorations?: BaremeMajoration[];
  envois?: EnvoiJournee[];
  // Lien de l'équipe costume (propositions de tenues), s'il existe.
  lienTenues?: string | null;
}) {
  const [tab, setTab] = useState<Tab>(ongletInitial ?? "bookings");
  // Changement d'onglet : le contenu arrive en fondu (pas au premier affichage de la page).
  const [ongletChange, setOngletChange] = useState(false);
  // Destinataires d'envois sans accusé ni réponse (pastille de l'onglet).
  const sansNouvelles = envois.reduce(
    (n, e) =>
      n +
      e.destinataires.filter(
        (d) =>
          d.envoye_le &&
          !d.accuse_le &&
          !(messagesByFigurant[d.figurant_id] ?? []).some((m) => m.sender === "figurant" && m.created_at > d.envoye_le!)
      ).length,
    0
  );
  const query = `?projet_id=${projetId}&date=${date}`;

  return (
    <div className="flex flex-col">
      {/* Vrais onglets (intercalaires) : l'onglet actif se fond dans le panneau en dessous. */}
      <div role="tablist" aria-label="Sections de la journée" className="flex items-end gap-1 overflow-x-auto border-b-2 border-border-strong px-1">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`onglet-journee-${t.value}`}
            aria-selected={tab === t.value}
            aria-controls="panneau-journee"
            onClick={() => {
              if (t.value !== tab) setOngletChange(true);
              setTab(t.value);
            }}
            className={cn(
              "-mb-0.5 shrink-0 whitespace-nowrap rounded-t-xl border-2 px-5 text-base font-semibold transition-colors",
              tab === t.value
                ? "border-border-strong border-b-ink bg-ink py-3.5 text-text"
                : "border-border bg-ink-raised-2 py-2.5 text-text-muted hover:border-border-strong hover:text-text"
            )}
          >
            {t.label}
            {t.value === "messages" && sansNouvelles > 0 && (
              <span className="ml-1.5 rounded-full bg-yellow/15 px-1.5 py-0.5 text-[11px] text-yellow">⏳ {sansNouvelles}</span>
            )}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="panneau-journee"
        aria-labelledby={`onglet-journee-${tab}`}
        className="flex flex-col gap-4 rounded-b-2xl border-2 border-t-0 border-border-strong bg-ink p-4 sm:p-5"
      >
      <div key={tab} className={ongletChange ? "contenu-entree flex flex-col gap-4" : "flex flex-col gap-4"}>
      {tab === "bookings" && (
        <div className="flex flex-col gap-4">
          {journeeId && (
            <BesoinsPanel
              besoins={besoins}
              bookings={bookings}
              journeeId={journeeId}
              totalRequis={totalRequis}
              projetId={projetId}
              fonctionsProjet={fonctionsProjet}
            />
          )}
          {journeeId && (
            <ConvocationSettingsPanel
              journeeId={journeeId}
              pieces={piecesConvocation}
              lieu={journeeLieu}
              projetLieu={projetLieu}
              precisions={convocationSettings.precisions ?? null}
              hmc={convocationSettings.hmc ?? null}
              accessoires={convocationSettings.accessoires ?? null}
              commentaires={convocationSettings.commentaires ?? null}
            />
          )}
          <BookingsTable
            fonctionsProjet={fonctionsProjet}
            besoinsFonctions={besoins.map((b) => b.fonction)}
            rows={bookings}
            projetId={projetId}
            date={date}
            templates={templates}
            journeeLieu={journeeLieu}
            convocationSettings={convocationSettings}
            initialReplies={initialReplies}
            messagesByFigurant={messagesByFigurant}
            projetIndemnites={projetIndemnites}
            baremeMajorations={baremeMajorations}
            autresJournees={autresDates}
            piecesConvocation={piecesConvocation}
            piecesModeles={piecesModeles}
          />
        </div>
      )}

      {tab === "essayage" && (
        <EssayagesPanel figurants={essayageFigurants} essayages={essayages} projetId={projetId} />
      )}

      {tab === "tenues" && (
        <TenuesJournee projetId={projetId} date={date} rows={bookings} lienCostume={lienTenues} publicOrigin={publicOrigin} />
      )}

      {tab === "messages" && (
        <MessagesJournee
          rows={bookings}
          envois={envois}
          projetId={projetId}
          date={date}
          templates={templates}
          journeeLieu={journeeLieu}
          publicOrigin={publicOrigin}
          piecesModeles={piecesModeles}
          messagesByFigurant={messagesByFigurant}
          reponsesATraiter={initialReplies}
        />
      )}

      {tab === "covoiturage" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`/bookings/documents/covoiturage${query}`} variant="secondary">
              🚗 Trombi covoiturage
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/covoiturage${query}&vue=liste`} variant="secondary">
              📋 Liste covoiturage
            </ButtonLink>
          </div>
          <CovoiturageBoard
            rows={covoiturageRows}
            date={date}
            projetId={projetId}
            tarifBase={covoiturageTarifBase}
            tarifPassager={covoiturageTarifPassager}
            autresDates={autresDates}
            lieu={journeeLieu}
          />
        </div>
      )}

      {tab === "documents" && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-text-muted">Documents & export</h2>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`/bookings/documents/liste-appel${query}`} variant="secondary">
              📞 Liste d&apos;appel
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/trombis${query}`} variant="secondary">
              🖼️ Trombis
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/apercu-photos${query}`} variant="secondary">
              📷 Aperçu des photos
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/trombis-hmc${query}`} variant="secondary">
              💄 Trombi HMC
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/fiches${query}`} variant="secondary">
              📏 Fiches mensuration
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/bordereau${query}`} variant="secondary">
              ✍️ Bordereau d&apos;émargement
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/covoiturage${query}`} variant="secondary">
              🚗 Trombi covoiturage
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/covoiturage${query}&vue=liste`} variant="secondary">
              📋 Liste covoiturage
            </ButtonLink>
            <ButtonLink href={`/bookings/documents/silhouettes${query}`} variant="secondary">
              🕴️ Tableau silhouette
            </ButtonLink>
            {/* Téléchargements : lien classique (un lien Next les préchargeait comme des pages → requêtes en échec). */}
            <AnchorButton href={`/bookings/documents/vcards${query}`} variant="secondary">
              📇 Vcards (tout le monde)
            </AnchorButton>
            <AnchorButton href={`/bookings/documents/vcards${query}&confirmes=1`} variant="secondary">
              📇 Vcards (confirmé·es du jour)
            </AnchorButton>
            <AjouterContactsMac libelle="📇 Ajouter à mes contacts (tout le monde)" demande={() => ({ type: "journee", projetId, date })} />
            <AjouterContactsMac libelle="📇 Ajouter à mes contacts (confirmé·es)" demande={() => ({ type: "journee", projetId, date, confirmes: true })} />
            {canExport && (
              <AnchorButton href={`/bookings/export${query}`} variant="secondary">
                📊 Exporter Excel
              </AnchorButton>
            )}
          </div>
          <ExportMyroleButtons projetId={projetId} date={date} />
          <PartageJourneeButton
            projetId={projetId}
            date={date}
            initialToken={journeePartage?.token ?? null}
            initialShowContacts={journeePartage?.showContacts ?? false}
            publicBaseUrl={`${publicOrigin}/partage/documents`}
          />
        </Card>
      )}
      </div>
      </div>
    </div>
  );
}
