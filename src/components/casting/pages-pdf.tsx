"use client";

import { useEffect, useRef, useState } from "react";

// Dessine les pages d'un PDF dans la page avec pdf.js, sans passer par l'afficheur PDF du navigateur. Celui-ci reste
// blanc dans certains navigateurs (Safari notamment) quand le PDF est un blob affiché dans un cadre : la politique de
// sécurité du site (object-src 'none') est héritée par le blob et bloque l'afficheur, qui est un module externe.
// Ici, chaque page devient une image (canvas) : rien à autoriser de plus dans la politique de sécurité.
export function PagesPdf({ blob, titre, onEchec }: { blob: Blob; titre: string; onEchec: () => void }) {
  const conteneur = useRef<HTMLDivElement>(null);
  const [etat, setEtat] = useState<"chargement" | "pret">("chargement");

  useEffect(() => {
    let annule = false;
    let detruire: (() => void) | null = null;
    async function dessiner() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const tache = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
        detruire = () => void tache.destroy();
        const doc = await tache.promise;
        const cible = conteneur.current;
        if (annule || !cible) return;
        cible.replaceChildren();
        // Pages à la largeur de la fenêtre, nettes sur écran Retina (densité de pixels de l'écran, plafonnée à 2).
        const largeur = Math.max(cible.clientWidth - 16, 300);
        const densite = Math.min(window.devicePixelRatio || 1, 2);
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          if (annule) return;
          const echelle = largeur / page.getViewport({ scale: 1 }).width;
          const vue = page.getViewport({ scale: echelle * densite });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(vue.width);
          canvas.height = Math.floor(vue.height);
          canvas.style.width = `${Math.floor(vue.width / densite)}px`;
          canvas.className = "mx-auto block max-w-full bg-white shadow";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${titre}, page ${n} sur ${doc.numPages}`);
          cible.appendChild(canvas);
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("canvas");
          await page.render({ canvas, canvasContext: ctx, viewport: vue }).promise;
          if (n === 1 && !annule) setEtat("pret");
        }
      } catch {
        if (!annule) onEchec();
      }
    }
    void dessiner();
    return () => {
      annule = true;
      detruire?.();
    };
    // onEchec change d'identité à chaque rendu parent : seul le fichier compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  return (
    <div className="relative h-[70vh] w-full overflow-auto rounded-lg border border-border bg-neutral-200 p-2">
      {etat === "chargement" && <p className="text-sm text-text-muted">Chargement…</p>}
      <div ref={conteneur} className="flex flex-col gap-2" />
    </div>
  );
}
