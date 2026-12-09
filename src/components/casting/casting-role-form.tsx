"use client";

import { useActionState, useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { AnchorButton, Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { Field, Input, Textarea, Select } from "@/components/ui/field";
import { BandeauBrouillon, useBrouillon } from "@/components/ui/brouillon";
import { BoutonApercuPdf } from "@/components/casting/apercu-pdf";
import { createCastingRole, updateCastingRoleCalibration } from "@/lib/casting/actions";
import { CATEGORIE_CACHET_LABELS, CASTING_MODE_LABELS, type CastingRole, type CategorieCachet } from "@/lib/casting/types";
import { LibelleEnvoi, useEtatEnregistrement } from "@/components/ui/libelle-envoi";

const DEFAULT_LABELS = ["Portrait", "Pied", "Autre"];

export function CastingRoleForm({
  projetId,
  role,
  categorieParDefaut = "role",
  ongletId,
  onDone,
}: {
  projetId: string;
  role?: CastingRole;
  // Catégorie proposée pour un nouveau casting (celle de l'onglet ouvert).
  categorieParDefaut?: CategorieCachet;
  // Onglet ouvert : le nouveau rôle y est rangé.
  ongletId?: string | null;
  onDone?: () => void;
}) {
  const action = role ? updateCastingRoleCalibration.bind(null, role.id) : createCastingRole.bind(null, projetId);
  const [state, formAction, pending] = useActionState(action, undefined);
  const enregistrement = useEtatEnregistrement(state, pending);
  const [labels, setLabels] = useState<string[]>(role?.photo_labels ?? DEFAULT_LABELS);
  const [labelInput, setLabelInput] = useState("");
  const [ouvertAgents, setOuvertAgents] = useState(role?.ouvert_agents ?? false);
  const pdfInputId = useId();
  const router = useRouter();
  const [pdfUploading, setPdfUploading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const pendingPdfRef = useRef<File | null>(null);
  // PDF choisi dans le champ mais pas encore enregistré : on peut l'ouvrir en aperçu avant de valider.
  const [pdfChoisi, setPdfChoisi] = useState<File | null>(null);
  const completedRoleRef = useRef<string | null>(null);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  // Brouillon automatique : si la session saute ou que la page se ferme avant « Enregistrer », rien n'est perdu.
  const brouillon = useBrouillon<string[]>({
    cle: role ? `role-${role.id}` : `role-nouveau-${projetId}-${ongletId ?? ""}`,
    formRef,
    extra: labels,
    surReprise: (v) => {
      if (Array.isArray(v) && v.every((x) => typeof x === "string")) setLabels(v);
    },
  });
  const { marquerEnregistre } = brouillon;
  useEffect(() => {
    if (state?.success) marquerEnregistre();
  }, [state, marquerEnregistre]);

  useEffect(() => {
    if (state?.error && !role) {
      Promise.resolve().then(() => setPdfUploading(false));
      return;
    }
    if (!state?.success || role) return;
    const roleId = state.roleId;
    if (!roleId || completedRoleRef.current === roleId) return;
    completedRoleRef.current = roleId;
    const pdf = pendingPdfRef.current;
    if (!pdf) {
      onDone?.();
      router.refresh();
      return;
    }
    const body = new FormData();
    body.set("pdf", pdf);
    fetch(`/casting/roles/${roleId}/pdf`, { method: "POST", body })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error ?? "Envoi du PDF impossible.");
        onDone?.();
      })
      .catch((error: unknown) => {
        setPdfError(
          `Le rôle a été créé, mais le PDF n'a pas été enregistré : ${error instanceof Error ? error.message : "erreur inconnue"}. ` +
          "Tu peux joindre le PDF depuis « Calibrer » sur le rôle créé ci-dessous."
        );
      })
      .finally(() => {
        pendingPdfRef.current = null;
        setPdfUploading(false);
        router.refresh();
      });
  }, [state, role, onDone, router]);

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    if (role) return;
    const data = new FormData(event.currentTarget);
    const pdf = data.get("pdf");
    // Always use the separate upload endpoint for create; never send the PDF
    // in the same multipart Server Action as the new role.
    event.preventDefault();
    setPdfError(null);
    const attachment = pdf instanceof File && pdf.size > 0 ? pdf : null;
    if (attachment && attachment.size > 20 * 1024 * 1024) {
      setPdfError("PDF trop volumineux (20 Mo maximum).");
      return;
    }
    pendingPdfRef.current = attachment;
    setPdfUploading(Boolean(attachment));
    data.delete("pdf");
    startTransition(() => formAction(data));
  }

  function addLabel() {
    const v = labelInput.trim();
    if (!v || labels.includes(v)) return;
    setLabels((prev) => [...prev, v]);
    setLabelInput("");
  }

  function removeLabel(l: string) {
    setLabels((prev) => prev.filter((x) => x !== l));
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={handleCreateSubmit} onInput={enregistrement.surModification} className="flex flex-col gap-4">
      <BandeauBrouillon propose={brouillon.propose} onReprendre={brouillon.reprendre} onEffacer={brouillon.effacer} />
      {ongletId && <input type="hidden" name="onglet_id" value={ongletId} />}

      <Bloc titre="Le rôle" aide="Ce qui le définit : nom, cachet, façon de caster et jours de tournage.">
        <Field label="Nom du rôle" required>
          <Input name="nom" required defaultValue={role?.nom} placeholder="Boulanger, Silhouettes marché..." />
        </Field>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Catégorie de cachet" required>
            <Select name="categorie_cachet" required defaultValue={role?.categorie_cachet ?? categorieParDefaut}>
              {Object.entries(CATEGORIE_CACHET_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mode de casting" required>
            <Select name="mode" required defaultValue={role?.mode ?? "selftape"}>
              {Object.entries(CASTING_MODE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="-mt-1 text-xs text-text-muted">
          Le mode est indicatif : le lien selftape et le planning présentiel restent tous les deux disponibles (pratique si
          une personne prévue en présentiel ne peut pas se déplacer).
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Tournage le (ou à partir du)">
            <Input type="date" name="date_tournage" defaultValue={role?.date_tournage ?? ""} />
          </Field>
          <Field label="Jusqu'au (si plusieurs jours)">
            <Input type="date" name="date_tournage_fin" defaultValue={role?.date_tournage_fin ?? ""} />
          </Field>
        </div>
      </Bloc>

      <Bloc titre="Ce qu'on demande aux candidat·es" aide="Ce que la personne voit et envoie sur son lien d'envoi (selftape).">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Date limite d'envoi (optionnel)">
            <Input type="date" name="date_limite_envoi" defaultValue={role?.date_limite_envoi ?? ""} />
          </Field>
          <Field label="Nombre de vidéos demandées">
            <Input type="number" name="nb_videos" min={0} defaultValue={role?.nb_videos ?? 1} className="w-24" />
          </Field>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 block text-xs font-medium text-text-muted">Photos demandées</legend>
          {labels.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {labels.map((l) => (
                <span key={l} className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-ink py-1 pl-3 pr-1 text-sm">
                  <input type="hidden" name="photo_label" value={l} />
                  {l}
                  <Button variant="ghostDanger" taille="icone" type="button" onClick={() => removeLabel(l)} aria-label={`Retirer la photo demandée : ${l}`}>
                    ×
                  </Button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-text-muted">Aucune photo demandée.</p>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={labelInput}
              aria-label="Nom de la photo demandée"
              onChange={(e) => setLabelInput(e.target.value)}
              onKeyDown={(e) => {
                // Entrée ajoute la photo au lieu d'enregistrer tout le formulaire.
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLabel();
                }
              }}
              placeholder="Autre photo à demander (ex. Profil)"
              className="flex-1 rounded-lg border border-border bg-ink px-3 py-1.5 text-sm outline-none focus:border-coral"
            />
            <Button type="button" variant="ghost" onClick={addLabel} disabled={!labelInput.trim()}>
              + Ajouter
            </Button>
          </div>
        </fieldset>

        <Field label="Questions oui / non (une par ligne)">
          <Textarea
            name="questions"
            rows={3}
            placeholder={"Parlez-vous anglais ?\nAvez-vous le permis de conduire ?"}
            defaultValue={(role?.questions ?? []).join("\n")}
          />
        </Field>
        <p className="-mt-1 text-xs text-text-muted">
          Réponse oui / non, précision facultative. Les réponses sont visibles dans le rôle et sur le lien réal.
        </p>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="demande_bande_demo" defaultChecked={role?.demande_bande_demo} className="accent-coral" />
          Demander aussi un lien de bande démo
        </label>
      </Bloc>

      <Bloc titre="Document du rôle" aide="Extrait de texte ou consignes de casting, en PDF (20 Mo maximum). Optionnel.">
        <div className="flex flex-col gap-1.5">
          {role?.pdf_filename && role.pdf_storage_path && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <AnchorButton variant="ghost" taille="petit" className="self-start"
                href={`/casting/roles/${role.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ouvrir le PDF « {role.pdf_filename} » (nouvel onglet)
              </AnchorButton>
              <BoutonApercuPdf source={{ url: `/casting/roles/${role.id}/pdf` }} titre={role.pdf_filename} />
              <label className="flex items-center gap-2 text-text-muted">
                <input type="checkbox" name="remove_pdf" className="accent-coral" />
                Retirer le PDF
              </label>
            </div>
          )}
          <input
            type="file"
            id={pdfInputId}
            name="pdf"
            aria-label="PDF du rôle"
            accept="application/pdf"
            onChange={(e) => setPdfChoisi(e.target.files?.[0] ?? null)}
            className="w-full rounded-lg border border-border bg-ink px-3 py-1.5 text-sm outline-none file:mr-3 file:rounded-full file:border-0 file:bg-ink-raised-2 file:px-3 file:py-1 file:text-xs file:font-medium"
          />
          {pdfChoisi && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-text-muted">
              <span>
                Nouveau fichier : {pdfChoisi.name}
                {role?.pdf_filename ? " (remplacera l'actuel à l'enregistrement)" : ""}
              </span>
              <BoutonApercuPdf source={{ fichier: pdfChoisi }} titre={pdfChoisi.name} />
            </div>
          )}
        </div>
      </Bloc>

      <Bloc titre="Qui voit le rôle" aide="Lien de partage avec la réalisation, et lien des agents.">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="visible_partage" defaultChecked={role?.visible_partage ?? true} className="accent-coral" />
          Visible sur le lien de partage réal
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="ouvert_agents"
            defaultChecked={role?.ouvert_agents}
            // Non contrôlée (le brouillon automatique peut la recocher) : l'état ne sert qu'à montrer les champs agents.
            onChange={(e) => setOuvertAgents(e.target.checked)}
            className="accent-coral"
          />
          Ouvert aux agents (visible sur leur lien)
        </label>
        {/* Masqués quand le rôle n'est pas ouvert aux agents, mais toujours envoyés : rien n'est perdu en décochant. */}
        <div hidden={!ouvertAgents} className="flex flex-col gap-3 rounded-xl border border-border p-3">
          <p className="text-xs text-text-muted">Ce que l&apos;agent voit du rôle sur son lien. Laisse vide ce que tu ne veux pas montrer.</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Âge recherché">
              <Input name="agents_age" defaultValue={role?.agents_age ?? ""} placeholder="30 ans, 25-35…" />
            </Field>
            <Field label="Séquence(s)">
              <Input name="agents_sequence" defaultValue={role?.agents_sequence ?? ""} placeholder="6, 4-8…" />
            </Field>
          </div>
          <Field label="Description du profil">
            <Textarea name="agents_description" rows={3} defaultValue={role?.agents_description ?? ""} placeholder="Cousin d'Eugène, uniquement au téléphone…" />
          </Field>
          <Field label="Répliques d'essai (montrées seulement aux agents dont le lien l'autorise)">
            <Textarea name="agents_repliques" rows={4} defaultValue={role?.agents_repliques ?? ""} />
          </Field>
        </div>
      </Bloc>

      <details open={!!role?.message_corps} className="group rounded-xl border border-border p-4">
        <summary className="cursor-pointer font-semibold">
          Mail d&apos;invitation{" "}
          <span className="text-sm font-normal text-text-muted">
            {role?.message_corps ? "· personnalisé" : "· message automatique (clique pour le personnaliser)"}
          </span>
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-xs text-text-muted">
            Laisse vide pour le message automatique. Mots remplacés pour chaque personne : <strong>{"{prenom}"}</strong>,{" "}
            <strong>{"{role}"}</strong>, <strong>{"{projet}"}</strong>, <strong>{"{date}"}</strong> (« le 12 septembre 2026 », ou
            « entre le 12/09/2026 et le 15/09/2026 » avec une date de fin : n&apos;écris pas « le » devant) et{" "}
            <strong>{"{lien}"}</strong>, le lien d&apos;envoi, obligatoire.
          </p>
          <textarea
            name="message_corps"
            aria-label="Corps du mail d'invitation"
            defaultValue={role?.message_corps ?? ""}
            rows={5}
            placeholder="Bonjour {prenom}, le rôle {role} vous intéresse ? Envoyez-nous vos vidéos via {lien}"
            className="w-full rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
          />
        </div>
      </details>

      {/* Toujours visible en bas de la fenêtre : on enregistre sans remonter tout le formulaire. */}
      <div className="sticky -bottom-5 -mx-1 -mb-5 flex flex-wrap items-center gap-3 border-t border-border bg-ink-raised px-1 pb-5 pt-3">
        <Button type="submit" disabled={pending || pdfUploading || !!(pdfError && state?.success)}>
          <LibelleEnvoi etat={pdfUploading ? "envoi" : role ? enregistrement.etat : pending ? "envoi" : "pret"} enCours="Enregistrement" envoye="Rôle enregistré">
            {role ? "Enregistrer" : "Créer le rôle"}
          </LibelleEnvoi>
        </Button>
        {state?.error && <p role="alert" className="text-sm font-medium text-danger">{state.error}</p>}
        {pdfError && <p role="alert" className="text-sm font-medium text-danger">{pdfError}</p>}
      </div>
    </form>
  );
}

// Un bloc du calibrage : titre, une ligne d'explication, puis ses champs.
function Bloc({ titre, aide, children }: { titre: string; aide: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div>
        <h3 className="font-semibold text-text">{titre}</h3>
        <p className="text-xs text-text-muted">{aide}</p>
      </div>
      {children}
    </section>
  );
}
