import { pagesDuSommaire, texteImprimable, type ProfilDuJour } from "@/lib/casting-presentiel/textes-du-jour";

// Fabrique, dans le navigateur, le document « Textes du jour » : une couverture avec le sommaire, puis pour chaque
// rôle une page de titre (nom du rôle, qui passe et à quelle heure) suivie de son extrait. Les pages de l'extrait
// sont reprises en images nettes (comme les autres PDF du site), avec les bibliothèques déjà en place.

export type RolePourDocument = {
  role: string;
  profils: ProfilDuJour[];
  // Le PDF du rôle ; null = pas de texte chargé (le rôle n'apparaît alors que dans le sommaire).
  octets: Uint8Array | null;
};

export type DocumentTextes = {
  blob: Blob;
  // Rôles dont le PDF n'a pas pu être lu (protégé, abîmé) : leur page de titre le dit, l'extrait n'y est pas.
  illisibles: string[];
};

const A4 = { l: 595.28, h: 841.89 };
const MARGE = 56;
const NOIR = 20;
const GRIS = 95;
// Netteté des pages reprises : ~200 points par pouce, plafonnée pour la mémoire du téléphone.
const ECHELLE = 200 / 72;
const COTE_MAX = 2300;

type Pdf = import("jspdf").jsPDF;
type DocPdfjs = import("pdfjs-dist").PDFDocumentProxy;

function enTete(pdf: Pdf, gauche: string, droite: string) {
  pdf.setFont("helvetica", "bold").setFontSize(9).setTextColor(NOIR);
  pdf.text(texteImprimable(gauche).toUpperCase(), MARGE, 48, { charSpace: 1.2 });
  pdf.setFont("helvetica", "normal");
  pdf.text(texteImprimable(droite), A4.l - MARGE, 48, { align: "right" });
  pdf.setDrawColor(NOIR).setLineWidth(2.5).line(MARGE, 60, A4.l - MARGE, 60);
}

// Grand titre qui tient dans la largeur : la taille baisse tant qu'il dépasse le nombre de lignes voulu.
function grandTitre(pdf: Pdf, texte: string, y: number, tailles: number[], lignesMax: number): number {
  const propre = texteImprimable(texte) || "-";
  let lignes: string[] = [];
  let taille = tailles[0];
  for (const t of tailles) {
    taille = t;
    pdf.setFont("helvetica", "bold").setFontSize(t);
    lignes = pdf.splitTextToSize(propre, A4.l - 2 * MARGE) as string[];
    if (lignes.length <= lignesMax) break;
  }
  if (lignes.length > lignesMax) {
    lignes = lignes.slice(0, lignesMax);
    lignes[lignesMax - 1] = `${lignes[lignesMax - 1].replace(/.{3}$/, "")}...`;
  }
  pdf.setTextColor(NOIR);
  const interligne = taille * 1.12;
  lignes.forEach((l, i) => pdf.text(l, MARGE, y + i * interligne));
  return y + (lignes.length - 1) * interligne;
}

function etiquette(pdf: Pdf, texte: string, y: number) {
  pdf.setFont("helvetica", "bold").setFontSize(10).setTextColor(GRIS);
  pdf.text(texte.toUpperCase(), MARGE, y, { charSpace: 2 });
}

function couverture(
  pdf: Pdf,
  o: { projet: string; dateLabel: string; lieu: string | null },
  sommaire: { role: string; page: number | null; nbProfils: number }[]
) {
  enTete(pdf, "Casting présentiel", o.dateLabel);
  etiquette(pdf, "Textes du jour", 150);
  let y = grandTitre(pdf, o.projet || "Casting", 196, [40, 32, 26], 3);
  pdf.setFont("helvetica", "normal").setFontSize(14).setTextColor(NOIR);
  y += 34;
  pdf.text(texteImprimable(o.dateLabel), MARGE, y);
  if (o.lieu) {
    y += 20;
    pdf.setFontSize(12).setTextColor(GRIS);
    pdf.text(pdf.splitTextToSize(`Lieu : ${texteImprimable(o.lieu)}`, A4.l - 2 * MARGE)[0] as string, MARGE, y);
  }
  y += 44;
  pdf.setDrawColor(NOIR).setLineWidth(0.8).line(MARGE, y, A4.l - MARGE, y);
  y += 28;
  etiquette(pdf, "Rôles du jour", y);
  y += 24;
  const pas = sommaire.length > 22 ? 15 : 20;
  const visibles = sommaire.slice(0, Math.floor((A4.h - MARGE - y) / pas) - 1);
  for (const s of visibles) {
    pdf.setFont("helvetica", "bold").setFontSize(12).setTextColor(NOIR);
    const droite = s.page === null ? "pas de texte" : `page ${s.page}`;
    const place = A4.l - 2 * MARGE - 150;
    pdf.text((pdf.splitTextToSize(texteImprimable(s.role) || "-", place) as string[])[0], MARGE, y);
    pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor(GRIS);
    pdf.text(`${s.nbProfils} profil${s.nbProfils > 1 ? "s" : ""}`, A4.l - MARGE - 78, y, { align: "right" });
    pdf.setTextColor(NOIR);
    pdf.text(droite, A4.l - MARGE, y, { align: "right" });
    pdf.setDrawColor(200).setLineWidth(0.4).line(MARGE, y + 6, A4.l - MARGE, y + 6);
    y += pas;
  }
  if (visibles.length < sommaire.length) {
    pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor(GRIS);
    pdf.text(`... et ${sommaire.length - visibles.length} autre(s) rôle(s), plus loin dans le document.`, MARGE, y);
  }
}

function pageDeTitre(
  pdf: Pdf,
  o: { projet: string; dateLabel: string },
  role: { role: string; profils: ProfilDuJour[] },
  suite: string
) {
  enTete(pdf, o.projet ? `Casting présentiel · ${o.projet}` : "Casting présentiel", o.dateLabel);
  etiquette(pdf, "Rôle", 190);
  let y = grandTitre(pdf, role.role, 246, [52, 42, 34, 28], 4);
  y += 30;
  pdf.setDrawColor(NOIR).setLineWidth(5).line(MARGE, y, MARGE + 70, y);
  y += 50;
  etiquette(pdf, role.profils.length > 1 ? `${role.profils.length} profils ce jour-là` : "1 profil ce jour-là", y);
  y += 24;

  // Liste de passage : une colonne, deux s'il y a beaucoup de monde ; au-delà, on le dit.
  const bas = A4.h - MARGE - 34;
  const pas = 18;
  const parColonne = Math.max(1, Math.floor((bas - y) / pas));
  const colonnes = role.profils.length > parColonne ? 2 : 1;
  const largeurColonne = (A4.l - 2 * MARGE) / colonnes;
  const places = parColonne * colonnes;
  const affiches = role.profils.length > places ? role.profils.slice(0, places - 1) : role.profils;
  affiches.forEach((p, i) => {
    const x = MARGE + Math.floor(i / parColonne) * largeurColonne;
    const yy = y + (i % parColonne) * pas;
    pdf.setFont("helvetica", "bold").setFontSize(11).setTextColor(NOIR);
    pdf.text(p.heure ?? "--:--", x, yy);
    pdf.setFont("helvetica", "normal");
    pdf.text((pdf.splitTextToSize(texteImprimable(p.nom) || "-", largeurColonne - 56) as string[])[0], x + 44, yy);
  });
  if (affiches.length < role.profils.length) {
    const i = affiches.length;
    pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor(GRIS);
    pdf.text(
      `... et ${role.profils.length - affiches.length} autre(s)`,
      MARGE + Math.floor(i / parColonne) * largeurColonne,
      y + (i % parColonne) * pas
    );
  }
  pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor(GRIS);
  pdf.text(suite, MARGE, A4.h - MARGE);
}

async function ajouterExtrait(pdf: Pdf, doc: DocPdfjs) {
  const canvas = document.createElement("canvas");
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const taille = page.getViewport({ scale: 1 });
    const echelle = Math.min(ECHELLE, COTE_MAX / Math.max(taille.width, taille.height));
    const vue = page.getViewport({ scale: echelle });
    canvas.width = Math.floor(vue.width);
    canvas.height = Math.floor(vue.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: vue }).promise;
    pdf.addPage([taille.width, taille.height], taille.width > taille.height ? "landscape" : "portrait");
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, taille.width, taille.height, undefined, "FAST");
    page.cleanup();
  }
  canvas.width = 0;
  canvas.height = 0;
}

export async function composerTextes(o: {
  projet: string;
  dateLabel: string;
  lieu: string | null;
  roles: RolePourDocument[];
  // Document de toute la journée : couverture + sommaire. Sans : un seul rôle, page de titre puis extrait.
  avecCouverture: boolean;
  surAvancement?: (fait: number, total: number) => void;
}): Promise<DocumentTextes> {
  const [{ jsPDF }, pdfjs] = await Promise.all([import("jspdf"), import("pdfjs-dist")]);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

  // D'abord ouvrir chaque texte : le sommaire a besoin du nombre de pages.
  const ouverts: { doc: DocPdfjs | null; fermer: () => void }[] = [];
  const illisibles: string[] = [];
  try {
    for (const r of o.roles) {
      if (!r.octets) {
        ouverts.push({ doc: null, fermer: () => {} });
        continue;
      }
      const tache = pdfjs.getDocument({ data: r.octets.slice() });
      try {
        ouverts.push({ doc: await tache.promise, fermer: () => void tache.destroy() });
      } catch {
        illisibles.push(r.role);
        ouverts.push({ doc: null, fermer: () => void tache.destroy() });
      }
    }

    const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
    let premiere = true;
    const nouvellePage = () => {
      if (premiere) premiere = false;
      else pdf.addPage("a4", "portrait");
    };

    if (o.avecCouverture) {
      const pages = pagesDuSommaire(o.roles.map((r, i) => ({ role: r.role, nbPages: r.octets ? (ouverts[i].doc?.numPages ?? 0) : null })));
      nouvellePage();
      couverture(pdf, o, pages.map((p, i) => ({ ...p, nbProfils: o.roles[i].profils.length })));
    }

    const aFaire = o.roles.filter((r) => r.octets).length;
    let fait = 0;
    for (let i = 0; i < o.roles.length; i++) {
      const r = o.roles[i];
      if (!r.octets) continue;
      const doc = ouverts[i].doc;
      nouvellePage();
      pageDeTitre(
        pdf,
        o,
        r,
        doc
          ? `Le texte suit : ${doc.numPages} page${doc.numPages > 1 ? "s" : ""}.`
          : "Ce texte n'a pas pu être repris ici (PDF protégé ou abîmé) : à télécharger à part."
      );
      if (doc) await ajouterExtrait(pdf, doc);
      fait += 1;
      o.surAvancement?.(fait, aFaire);
    }
    return { blob: pdf.output("blob"), illisibles };
  } finally {
    ouverts.forEach((x) => x.fermer());
  }
}
