"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { t, DEFAULT_LANG, type Lang } from "@/lib/i18n/partage";

export function DownloadPdfButton({
  filename,
  orientation = "portrait",
  lang = DEFAULT_LANG,
  auto = false,
}: {
  filename: string;
  orientation?: "portrait" | "landscape";
  lang?: Lang;
  // Page ouverte par un bouton « Télécharger » (adresse en ?telecharger=1) : le PDF part tout seul, une seule fois.
  auto?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  // Feuilles déjà prêtes sur le total : la feuille sort de la fente à mesure (animations, septième série).
  const [avance, setAvance] = useState<{ fait: number; total: number } | null>(null);
  const [etatAuto, setEtatAuto] = useState<"non" | "prepare" | "fait">(auto ? "prepare" : "non");
  const lance = useRef(false);

  useEffect(() => {
    if (!auto || lance.current) return;
    lance.current = true;
    // L'adresse perd son ?telecharger=1 : recharger ou partager la page ne relance pas le téléchargement.
    const adresse = new URL(window.location.href);
    adresse.searchParams.delete("telecharger");
    window.history.replaceState(window.history.state, "", adresse);
    const partir = () => void download().then(() => setEtatAuto("fait"));
    if (document.readyState === "complete") partir();
    else window.addEventListener("load", partir, { once: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  async function download() {
    setLoading(true);
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import("jspdf"),
        import("html2canvas-pro"),
      ]);

      const sheets = Array.from(document.querySelectorAll<HTMLElement>("[data-print-sheet]"));
      if (sheets.length === 0) return;
      setAvance({ fait: 0, total: sheets.length });
      // Feuilles réduites à l'écran (FeuilleAjustee) : vraie taille pour la capture.
      document.documentElement.classList.add("capture-pdf");
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const pdf = new jsPDF({ orientation, unit: "mm", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < sheets.length; i++) {
        const canvas = await html2canvas(sheets[i], { scale: 3, backgroundColor: "#ffffff" });
        const imgData = canvas.toDataURL("image/jpeg", 0.95);
        const ratio = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
        const w = canvas.width * ratio;
        const h = canvas.height * ratio;
        const x = (pageWidth - w) / 2;
        const y = 0;
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, "JPEG", x, y, w, h);
        setAvance({ fait: i + 1, total: sheets.length });
      }

      // Le temps de voir la feuille sortie en entier (rien à attendre si on a demandé moins de mouvement).
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) await new Promise((r) => setTimeout(r, 450));

      pdf.save(filename);
    } finally {
      document.documentElement.classList.remove("capture-pdf");
      setLoading(false);
      setAvance(null);
    }
  }

  return (
    <>
      {loading && avance && (
        // Pendant la préparation : la feuille sort d'une fente, comme d'une imprimante. Le texte dit où on en est.
        <div className="imprimante print-hide" role="status">
          <div className="imprimante-boite">
            <div className="imprimante-fente" aria-hidden="true" />
            <div className="imprimante-sortie" aria-hidden="true">
              <div className="imprimante-feuille" style={{ "--sortie": avance.total ? avance.fait / avance.total : 0 } as CSSProperties}>
                <span /><span /><span /><span /><span /><span />
              </div>
            </div>
            <p>
              {t(lang, "generation_pdf")} {avance.fait} / {avance.total}
            </p>
          </div>
        </div>
      )}
      {etatAuto !== "non" && (
        <span role="status" className="print-hide text-sm font-semibold text-text">
          {t(lang, etatAuto === "prepare" ? "pdf_se_prepare" : "pdf_telecharge")}
        </span>
      )}
      <Button type="button" variant="secondary" className="print-hide" onClick={download} disabled={loading}>
        {loading ? t(lang, "generation_pdf") : t(lang, "telecharger_pdf")}
      </Button>
    </>
  );
}
