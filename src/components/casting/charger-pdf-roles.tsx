"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modale } from "@/components/ui/modale";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { BoutonApercuPdf } from "@/components/casting/apercu-pdf";
import { decider, rapprocherPdf, type Certitude, type Decision, type RolePourPdf } from "@/lib/casting/pdf-roles";
import { tailleLisible } from "@/lib/pieces/types";
import { cn } from "@/lib/cn";

const PDF_MAX_OCTETS = 20 * 1024 * 1024; // même limite que le PDF ajouté depuis « Calibrer »

type Ligne = {
  cle: string;
  fichier: File;
  roleId: string;
  certitude: Certitude;
  charger: boolean;
  etat: "attente" | "envoi" | "ok" | "erreur";
  message?: string;
};

const TEXTE_CERTITUDE: Record<Certitude, string> = {
  exact: "Rôle trouvé",
  approchee: "Rôle probable : vérifie",
  ambigue: "Plusieurs rôles possibles : choisis",
  aucune: "Aucun rôle trouvé : choisis ou ignore",
};

// Plusieurs PDF d'un coup : chacun est rangé dans le rôle dont le nom ressemble au sien, on vérifie l'aperçu
// avant de valider, puis ils sont enregistrés dans le calibrage de chaque rôle (comme le PDF d'un seul rôle,
// qui part ensuite avec les mails d'invitation et ceux des agents).
export function ChargerPdfRoles({ roles }: { roles: RolePourPdf[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [remplacer, setRemplacer] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [termine, setTermine] = useState(false);
  const [survol, setSurvol] = useState(false);

  const rolesTries = useMemo(() => [...roles].sort((a, b) => a.nom.localeCompare(b.nom, "fr")), [roles]);
  const decisions: Decision[] = useMemo(
    () => decider(lignes.map((l) => ({ roleId: l.roleId, charger: l.charger })), roles, remplacer),
    [lignes, roles, remplacer]
  );
  const nbACharger = decisions.filter((d) => d === "charger").length;

  function ajouter(liste: FileList | File[]) {
    const nouveaux = Array.from(liste).filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (nouveaux.length === 0) return;
    const rapproches = rapprocherPdf(nouveaux.map((f) => f.name), roles);
    setTermine(false);
    setLignes((prev) => [
      ...prev,
      ...nouveaux.map((fichier, i) => ({
        cle: `${fichier.name}-${fichier.size}-${fichier.lastModified}-${prev.length + i}`,
        fichier,
        roleId: rapproches[i].roleId ?? "",
        certitude: rapproches[i].certitude,
        charger: true,
        etat: "attente" as const,
      })),
    ]);
  }

  function modifier(cle: string, patch: Partial<Ligne>) {
    setLignes((prev) => prev.map((l) => (l.cle === cle ? { ...l, ...patch } : l)));
  }

  async function lancer() {
    setEnCours(true);
    for (let i = 0; i < lignes.length; i++) {
      if (decisions[i] !== "charger") continue;
      const l = lignes[i];
      if (l.fichier.size > PDF_MAX_OCTETS) {
        modifier(l.cle, { etat: "erreur", message: "PDF trop volumineux (20 Mo maximum)." });
        continue;
      }
      modifier(l.cle, { etat: "envoi", message: undefined });
      const body = new FormData();
      body.set("pdf", l.fichier);
      try {
        const res = await fetch(`/casting/roles/${l.roleId}/pdf`, { method: "POST", body });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) modifier(l.cle, { etat: "erreur", message: json.error ?? "Envoi impossible." });
        else modifier(l.cle, { etat: "ok" });
      } catch {
        modifier(l.cle, { etat: "erreur", message: "Envoi impossible : vérifie ta connexion et réessaie." });
      }
    }
    setEnCours(false);
    setTermine(true);
    router.refresh();
  }

  function fermer() {
    if (enCours) return;
    setOuvert(false);
    setLignes([]);
    setRemplacer(false);
    setTermine(false);
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOuvert(true)}>
        📎 Charger des PDF
      </Button>
      {ouvert && (
        <Modale
          large
          bloquee={enCours}
          onClose={fermer}
          titre="Charger des PDF dans les rôles"
          sousTitre="Chaque PDF est rangé dans le rôle dont le nom ressemble au sien. Tu vérifies, puis tu valides : ils sont ensuite joints aux mails de ces rôles."
        >
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setSurvol(true);
            }}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSurvol(false);
              ajouter(e.dataTransfer.files);
            }}
            className={cn("flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed p-3", survol ? "zone-depot zone-depot-active border-coral bg-coral/10" : "zone-depot border-border-strong")}
          >
            <button
              type="button"
              disabled={enCours}
              onClick={() => inputRef.current?.click()}
              className="rounded-full border-2 border-border-strong px-4 py-1.5 text-sm font-semibold hover:border-coral disabled:opacity-50"
            >
              Choisir des PDF
            </button>
            <span className="text-xs text-text-muted">ou glisse-les ici (plusieurs à la fois). Conseil : nomme chaque fichier comme son rôle.</span>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) ajouter(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {lignes.length > 0 && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={remplacer} disabled={enCours} onChange={(e) => setRemplacer(e.target.checked)} className="accent-coral" />
                Remplacer aussi le PDF des rôles qui en ont déjà un
              </label>

              <ul className="flex flex-col gap-2">
                {lignes.map((l, i) => {
                  const d = decisions[i];
                  const role = roles.find((r) => r.id === l.roleId);
                  const note =
                    l.etat === "ok"
                      ? "✓ Enregistré"
                      : l.etat === "envoi"
                        ? "Envoi…"
                        : l.etat === "erreur"
                          ? `✕ ${l.message ?? "Échec"}`
                          : d === "deja_un_pdf"
                            ? `Ce rôle a déjà « ${role?.pdfFilename} » : coche « Remplacer » pour le changer`
                            : d === "doublon"
                              ? "Un autre fichier va déjà dans ce rôle : celui-ci est ignoré"
                              : d === "pas_de_role"
                                ? TEXTE_CERTITUDE[l.certitude]
                                : role?.pdfFilename
                                  ? `Remplacera « ${role.pdfFilename} »`
                                  : l.certitude === "approchee"
                                    ? TEXTE_CERTITUDE.approchee
                                    : null;
                  const probleme = l.etat === "erreur" || d === "pas_de_role" || d === "deja_un_pdf" || d === "doublon";
                  return (
                    <li key={l.cle} className={cn("flex flex-col gap-2 rounded-xl border p-3", probleme ? "border-danger/60" : "border-border-strong")}>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="checkbox"
                          aria-label={`Charger ${l.fichier.name}`}
                          checked={l.charger}
                          disabled={enCours || l.etat === "ok"}
                          onChange={(e) => modifier(l.cle, { charger: e.target.checked })}
                          className="accent-coral"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{l.fichier.name}</span>
                        <span className="text-xs text-text-muted">{tailleLisible(l.fichier.size)}</span>
                        <BoutonApercuPdf source={{ fichier: l.fichier }} titre={l.fichier.name} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-text-muted">dans le rôle</span>
                        <Select
                          value={l.roleId}
                          disabled={enCours || l.etat === "ok"}
                          onChange={(e) => modifier(l.cle, { roleId: e.target.value, certitude: "exact", etat: "attente", message: undefined })}
                          className="max-w-xs"
                          aria-label={`Rôle de ${l.fichier.name}`}
                        >
                          <option value="">— Aucun —</option>
                          {rolesTries.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.nom}
                              {r.pdfFilename ? " (a déjà un PDF)" : ""}
                            </option>
                          ))}
                        </Select>
                        {note && <span className={cn("text-xs", probleme ? "text-danger" : l.etat === "ok" ? "text-turquoise" : "text-text-muted")}>{note}</span>}
                        {l.etat === "attente" && (
                          <button
                            type="button"
                            disabled={enCours}
                            onClick={() => setLignes((prev) => prev.filter((x) => x.cle !== l.cle))}
                            className="ml-auto text-xs font-semibold text-text-muted hover:text-danger"
                          >
                            ✕ Retirer
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" onClick={lancer} disabled={enCours || nbACharger === 0}>
                  {enCours ? "Chargement…" : nbACharger === 0 ? "Rien à charger" : `Charger ${nbACharger} PDF`}
                </Button>
                {termine && (
                  <Button type="button" variant="secondary" onClick={fermer}>
                    Fermer
                  </Button>
                )}
              </div>
            </>
          )}
        </Modale>
      )}
    </>
  );
}
