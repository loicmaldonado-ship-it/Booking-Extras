import { ageOnDate, type GuardiansData } from "@/lib/minors/model";
import { nomComplet } from "@/lib/noms";

const date = (v: string | null) => (v ? v.split("-").reverse().join("/") : "……………");
const LIGNE = "…………………………………………………………………………………………………………………………";
const titre = "text-[13px] font-bold uppercase";
export type DonneesAutorisation = {
  project: { nom: string; societe_production: string | null; lieu: string | null };
  child: { prenom: string; nom: string; date_naissance: string | null; adresse: string | null; code_postal: string | null; ville: string | null };
  dossier: { tournage_debut: string | null; tournage_fin: string | null; role_label: string | null; cachet_info: string | null };
  guardians: GuardiansData;
};

// L'autorisation parentale pré-remplie, sur le modèle officiel de la DRIEETS d'Île-de-France : mêmes rubriques, même
// engagement, mêmes signatures. Ce que le site connaît est écrit ; le reste garde ses pointillés.
export function AutorisationDocument({ data }: { data: DonneesAutorisation }) {
  const second = !("absence_reason" in data.guardians.second) ? data.guardians.second : null;
  const plusDe13 = (ageOnDate(data.child.date_naissance, data.dossier.tournage_debut ?? undefined) ?? 0) >= 13;
  return (
    <article className="flex flex-col gap-4 rounded-xl bg-white p-8 text-[13px] leading-relaxed text-black">
      <h2 className="text-center text-lg font-bold uppercase">Autorisation parentale</h2>
      <section>
        <p><span className={titre}>Enfant :</span> Nom / Prénom : <strong>{data.child.nom.toUpperCase()} {data.child.prenom}</strong> — Date de naissance : <strong>{date(data.child.date_naissance)}</strong> — Lieu de naissance : ……………………………</p>
        <p>Adresse : <strong>{[data.child.adresse, data.child.code_postal, data.child.ville].filter(Boolean).join(" ")}</strong></p>
      </section>
      <section>
        <p className={titre}>Représentant légal 1 (père / mère / tuteur / majeur autorisé par les détenteurs de l’autorité parentale*) :</p>
        <p>Madame / Monsieur* : <strong>{nomComplet(data.guardians.first)}</strong> — Nom de naissance : ……………………………</p>
        <p>Adresse : <strong>{data.guardians.first.adresse}</strong></p>
        <p>Téléphone : <strong>{data.guardians.first.telephone}</strong> — Email : <strong>{data.guardians.first.email}</strong></p>
      </section>
      <section>
        <p className={titre}>Représentant légal 2 (père / mère / tuteur / majeur autorisé par les détenteurs de l’autorité parentale*) :</p>
        {second ? (
          <>
            <p>Madame / Monsieur* : <strong>{nomComplet(second)}</strong> — Nom de naissance : ……………………………</p>
            <p>Adresse (si différente) : <strong>{second.adresse}</strong></p>
            <p>Téléphone : <strong>{second.telephone}</strong> — Email : <strong>{second.email}</strong></p>
          </>
        ) : (
          <p><strong>{"absence_reason" in data.guardians.second && data.guardians.second.absence_reason === "decede" ? "Décédé·e." : "N’exerce pas l’autorité parentale."}</strong> Joindre le justificatif au dossier (situation particulière relative à l’autorité parentale).</p>
        )}
      </section>
      <p>☐ Mariés &nbsp; ☐ Divorcés &nbsp; ☐ Séparés &nbsp; ☐ Célibataire &nbsp; ☐ Concubinage &nbsp; ☐ Veuf(ve) &nbsp; ☐ Tuteurs &nbsp; ☐ Pacsés</p>
      <section>
        <p className={titre}>Adresse(s) précise(s) du lieu de travail de l’enfant (dates si plusieurs adresses) :</p>
        <p>{data.project.lieu ? <strong>{data.project.lieu}</strong> : LIGNE}</p><p>{LIGNE}</p>
      </section>
      <section>
        <p className={titre}>Identité de la personne chargée de la surveillance de l’enfant en cas d’absence parentale pendant le tournage, les heures de repos et les trajets :</p>
        <p>Nom / Prénom : ………………………………………… Fonction (ou qualité) : …………………………………………</p>
      </section>
      <section>
        <p className={titre}>En cas d’hébergement en dehors du domicile familial, date et lieu de l’hébergement — mesures de sûreté / sécurité pour l’enfant :</p>
        <p>{LIGNE}</p><p>{LIGNE}</p>
      </section>
      <p className="text-xs">(*) Rayer les mentions inutiles</p>
      <p>La Société <strong>{data.project.societe_production || "……………………………………"}</strong> entreprend la production du projet intitulé provisoirement et/ou définitivement « <strong>{data.project.nom}</strong> ».</p>
      <p>La réalisation est prévue pendant ………… jours, du <strong>{date(data.dossier.tournage_debut)}</strong> au <strong>{date(data.dossier.tournage_fin)}</strong>, et l’œuvre sera diffusée sur les chaînes de télévision ou sur internet ou au cinéma.</p>
      <p>Emploi prévu pour l’enfant : <strong>{data.dossier.role_label || "……………………………"}</strong> — Rémunération : <strong>{data.dossier.cachet_info || "……………………………"}</strong></p>
      <p>Les titulaires de l’autorité parentale soussignés autorisent leur enfant à participer au projet, dans les conditions précédemment décrites.</p>
      <p>Ils déclarent avoir lu le scénario, avoir reçu toutes précisions sur le projet et avoir été pleinement informés par la société des conditions de participation de leur enfant à ce projet.</p>
      <div className={`mt-4 grid gap-4 ${plusDe13 ? "grid-cols-3" : "grid-cols-2"}`}>
        <p className="min-h-28 border-t-2 border-black pt-2">Date et signature<br />représentant légal 1</p>
        {second ? <p className="min-h-28 border-t-2 border-black pt-2">Date et signature<br />représentant légal 2</p> : <p className="min-h-28 border-t-2 border-black pt-2">Représentant légal 2 : sans objet</p>}
        {plusDe13 && <p className="min-h-28 border-t-2 border-black pt-2">Date et signature de l’enfant (+ 13 ans), avec la mention « avis favorable »</p>}
      </div>
    </article>
  );
}
