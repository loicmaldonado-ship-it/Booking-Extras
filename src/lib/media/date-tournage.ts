// Heure de tournage d'une vidéo MP4 / MOV (iPhone compris), lue dans le fichier lui-même : la boîte « mvhd » du sommaire
// (« moov ») garde la date de création en secondes depuis le 1er janvier 1904 (UTC). On ne lit que les en-têtes des
// boîtes et le sommaire (quelques centaines de Ko), jamais la vidéo entière, même pour un fichier de plusieurs Go.
// Renvoie null si la date est absente ou invraisemblable.

const SECONDES_1904_1970 = 2082844800;
const SOMMAIRE_MAX = 16 * 1024 * 1024;

type Lisible = { size: number; slice(debut: number, fin: number): { arrayBuffer(): Promise<ArrayBuffer> } };

async function lire(f: Lisible, debut: number, longueur: number): Promise<DataView> {
  return new DataView(await f.slice(debut, Math.min(f.size, debut + longueur)).arrayBuffer());
}

function dateMvhd(vue: DataView, debut: number): Date | null {
  // mvhd : version (1 octet), drapeaux (3), puis creation_time sur 4 octets (version 0) ou 8 (version 1).
  if (debut + 16 > vue.byteLength) return null;
  const version = vue.getUint8(debut);
  const secondes1904 = version === 1 ? Number(vue.getBigUint64(debut + 4)) : vue.getUint32(debut + 4);
  if (!secondes1904) return null;
  const d = new Date((secondes1904 - SECONDES_1904_1970) * 1000);
  const annee = d.getUTCFullYear();
  if (annee < 2005 || d.getTime() > Date.now() + 24 * 3600 * 1000) return null;
  return d;
}

// Cherche « mvhd » parmi les boîtes filles du sommaire.
function chercherMvhd(vue: DataView): Date | null {
  let pos = 0;
  while (pos + 8 <= vue.byteLength) {
    let taille = vue.getUint32(pos);
    const type = String.fromCharCode(vue.getUint8(pos + 4), vue.getUint8(pos + 5), vue.getUint8(pos + 6), vue.getUint8(pos + 7));
    let entete = 8;
    if (taille === 1 && pos + 16 <= vue.byteLength) {
      taille = Number(vue.getBigUint64(pos + 8));
      entete = 16;
    }
    if (taille < entete) return null;
    if (type === "mvhd") return dateMvhd(vue, pos + entete);
    pos += taille;
  }
  return null;
}

export async function dateDeTournage(fichier: Lisible): Promise<Date | null> {
  try {
    let pos = 0;
    // Boîtes de premier niveau : ftyp, (wide), mdat (la vidéo, sautée), moov (le sommaire, au début ou à la fin).
    for (let n = 0; n < 64 && pos + 8 <= fichier.size; n++) {
      const entete = await lire(fichier, pos, 16);
      let taille = entete.getUint32(0);
      const type = String.fromCharCode(entete.getUint8(4), entete.getUint8(5), entete.getUint8(6), entete.getUint8(7));
      let longueurEntete = 8;
      if (taille === 1) {
        if (entete.byteLength < 16) return null;
        taille = Number(entete.getBigUint64(8));
        longueurEntete = 16;
      } else if (taille === 0) {
        taille = fichier.size - pos;
      }
      if (taille < longueurEntete) return null;
      if (type === "moov") {
        if (taille > SOMMAIRE_MAX) return null;
        return chercherMvhd(await lire(fichier, pos + longueurEntete, taille - longueurEntete));
      }
      pos += taille;
    }
    return null;
  } catch {
    return null;
  }
}
