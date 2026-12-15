// Heure de tournage d'une vidéo MP4 / MOV (iPhone compris). On ne lit que les en-têtes des boîtes et le sommaire
// (« moov », quelques centaines de Ko), jamais la vidéo entière, même pour un fichier de plusieurs Go.
//
// Quatre sources, de la plus sûre à la moins sûre (16/12/2026) :
// 1. « com.apple.quicktime.creationdate » (moov/meta, ou moov/udta/meta) : l'heure de la prise de vue écrite par
//    l'appareil photo de l'iPhone, avec le fuseau (« 2026-12-15T10:12:30+0100 »).
// 2. « ©day » (moov/udta) : même information chez d'autres appareils.
// 3. « mvhd » : date de création du fichier, en secondes depuis 1904 (UTC). Juste pour un fichier tout droit sorti de
//    l'appareil.
// 4. La date que le navigateur donne au fichier (File.lastModified). Quand Safari sur iPhone convertit une vidéo HEVC
//    choisie dans Photos (réglage « Automatique » du sélecteur, celui par défaut), le fichier envoyé est refait : plus de
//    1 ni de 2, et mvhd = l'heure de la conversion, donc de l'envoi. Mais Safari met alors dans lastModified la date de
//    la prise de vue venue de Photos (vérifié dans le simulateur iOS, 15/12/2026).
// Une date « de maintenant » (moins de 5 min) en 3 ou 4 est ignorée : c'est celle de l'envoi, pas du tournage.
// Renvoie null si aucune date vraisemblable n'est trouvée (« Heure inconnue »).

const SECONDES_1904_1970 = 2082844800;
const SOMMAIRE_MAX = 16 * 1024 * 1024;
// Une date de fichier plus récente que ça au moment de la lecture = fichier fabriqué à l'envoi, pas l'heure de tournage.
const RECENTE_MS = 5 * 60 * 1000;

type Lisible = {
  size: number;
  lastModified?: number;
  slice(debut: number, fin: number): { arrayBuffer(): Promise<ArrayBuffer> };
};
type Boite = { type: string; debut: number; fin: number }; // debut/fin : contenu, sans l'en-tête

async function lire(
  f: Lisible,
  debut: number,
  longueur: number,
): Promise<DataView> {
  return new DataView(
    await f.slice(debut, Math.min(f.size, debut + longueur)).arrayBuffer(),
  );
}

const quatre = (vue: DataView, pos: number) =>
  String.fromCharCode(
    vue.getUint8(pos),
    vue.getUint8(pos + 1),
    vue.getUint8(pos + 2),
    vue.getUint8(pos + 3),
  );

// Boîtes filles entre debut et fin.
function boites(vue: DataView, debut: number, fin: number): Boite[] {
  const liste: Boite[] = [];
  let pos = debut;
  while (pos + 8 <= fin) {
    let taille = vue.getUint32(pos);
    const type = quatre(vue, pos + 4);
    let entete = 8;
    if (taille === 1) {
      if (pos + 16 > fin) break;
      taille = Number(vue.getBigUint64(pos + 8));
      entete = 16;
    } else if (taille === 0) {
      taille = fin - pos;
    }
    if (taille < entete || pos + taille > fin) break;
    liste.push({ type, debut: pos + entete, fin: pos + taille });
    pos += taille;
  }
  return liste;
}

function vraisemblable(d: Date): Date | null {
  if (Number.isNaN(d.getTime())) return null;
  if (d.getUTCFullYear() < 2005 || d.getTime() > Date.now() + 24 * 3600 * 1000)
    return null;
  return d;
}

// « 2026-12-15T10:12:30+0100 », « …+01:00 », « …Z » ; sans fuseau, on le lit comme de l'UTC (même base que mvhd).
export function lireDateTexte(texte: string): Date | null {
  const m = texte
    .trim()
    .match(
      /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?/,
    );
  if (!m) return null;
  const [, a, mo, j, h, mi, s = "00", fuseau] = m;
  const tz =
    !fuseau || fuseau === "Z"
      ? "Z"
      : `${fuseau.slice(0, 3)}:${fuseau.slice(-2)}`;
  return vraisemblable(new Date(`${a}-${mo}-${j}T${h}:${mi}:${s}${tz}`));
}

function dateMvhd(vue: DataView, b: Boite): Date | null {
  // mvhd : version (1 octet), drapeaux (3), puis creation_time sur 4 octets (version 0) ou 8 (version 1).
  if (b.debut + 16 > b.fin) return null;
  const version = vue.getUint8(b.debut);
  const secondes1904 =
    version === 1
      ? Number(vue.getBigUint64(b.debut + 4))
      : vue.getUint32(b.debut + 4);
  if (!secondes1904) return null;
  return vraisemblable(new Date((secondes1904 - SECONDES_1904_1970) * 1000));
}

const texteUtf8 = (vue: DataView, debut: number, fin: number) =>
  new TextDecoder().decode(
    new Uint8Array(
      vue.buffer,
      vue.byteOffset + debut,
      Math.max(0, fin - debut),
    ),
  );

// Boîte « meta » façon Apple : hdlr « mdta » + keys (les noms) + ilst (les valeurs, rangées par numéro de clé).
function dateMetaApple(vue: DataView, meta: Boite): Date | null {
  // Dans un MOV, « meta » n'a pas de version/drapeaux ; dans un MP4 (sous udta), si : 4 octets de plus à sauter.
  const debut =
    meta.debut + 8 <= meta.fin && quatre(vue, meta.debut + 4) === "hdlr"
      ? meta.debut
      : meta.debut + 4;
  const filles = boites(vue, debut, meta.fin);
  const keys = filles.find((b) => b.type === "keys");
  const ilst = filles.find((b) => b.type === "ilst");
  if (!keys || !ilst || keys.debut + 8 > keys.fin) return null;
  const noms: string[] = [];
  let pos = keys.debut + 8; // version/drapeaux + nombre d'entrées
  while (pos + 8 <= keys.fin) {
    const taille = vue.getUint32(pos);
    if (taille < 8 || pos + taille > keys.fin) break;
    noms.push(texteUtf8(vue, pos + 8, pos + taille));
    pos += taille;
  }
  const rang = noms.indexOf("com.apple.quicktime.creationdate");
  if (rang < 0) return null;
  for (const valeur of boites(vue, ilst.debut, ilst.fin)) {
    // Le type de la boîte est le numéro de la clé (à partir de 1), écrit sur 4 octets.
    if (vue.getUint32(valeur.debut - 4) !== rang + 1) continue;
    const data = boites(vue, valeur.debut, valeur.fin).find(
      (b) => b.type === "data",
    );
    if (!data || data.debut + 8 > data.fin) return null;
    return lireDateTexte(texteUtf8(vue, data.debut + 8, data.fin)); // type (4) + langue (4), puis le texte
  }
  return null;
}

// « ©day » dans udta : taille du texte (2 octets) + langue (2), puis le texte.
function dateDay(vue: DataView, b: Boite): Date | null {
  if (b.debut + 4 > b.fin) return null;
  const longueur = vue.getUint16(b.debut);
  return lireDateTexte(
    texteUtf8(vue, b.debut + 4, Math.min(b.fin, b.debut + 4 + longueur)),
  );
}

export function dateDuSommaire(
  vue: DataView,
  maintenant = Date.now(),
): Date | null {
  const filles = boites(vue, 0, vue.byteLength);
  let apple: Date | null = null;
  let day: Date | null = null;
  let mvhd: Date | null = null;
  for (const b of filles) {
    if (b.type === "mvhd") mvhd = dateMvhd(vue, b);
    else if (b.type === "meta") apple ??= dateMetaApple(vue, b);
    else if (b.type === "udta") {
      for (const u of boites(vue, b.debut, b.fin)) {
        if (u.type === "©day") day ??= dateDay(vue, u);
        else if (u.type === "meta") apple ??= dateMetaApple(vue, u);
      }
    }
  }
  if (apple) return apple;
  if (day) return day;
  if (mvhd && maintenant - mvhd.getTime() < RECENTE_MS) return null;
  return mvhd;
}

// Date que le navigateur donne au fichier (File.lastModified), en dernier recours. Un navigateur qui ne la connaît pas
// met « maintenant » : ignorée, comme une date mvhd récente.
export function dateDuNavigateur(
  lastModified: number | undefined,
  maintenant = Date.now(),
): Date | null {
  if (
    typeof lastModified !== "number" ||
    !Number.isFinite(lastModified) ||
    lastModified <= 0
  )
    return null;
  if (maintenant - lastModified < RECENTE_MS) return null;
  return vraisemblable(new Date(lastModified));
}

export async function dateDeTournage(
  fichier: Lisible,
  maintenant = Date.now(),
): Promise<Date | null> {
  return (
    (await dateDuFichier(fichier, maintenant)) ??
    dateDuNavigateur(fichier.lastModified, maintenant)
  );
}

async function dateDuFichier(
  fichier: Lisible,
  maintenant: number,
): Promise<Date | null> {
  try {
    let pos = 0;
    // Boîtes de premier niveau : ftyp, (wide), mdat (la vidéo, sautée), moov (le sommaire, au début ou à la fin).
    for (let n = 0; n < 64 && pos + 8 <= fichier.size; n++) {
      const entete = await lire(fichier, pos, 16);
      let taille = entete.getUint32(0);
      const type = quatre(entete, 4);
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
        return dateDuSommaire(
          await lire(fichier, pos + longueurEntete, taille - longueurEntete),
          maintenant,
        );
      }
      pos += taille;
    }
    return null;
  } catch {
    return null;
  }
}
