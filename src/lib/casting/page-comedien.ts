import "server-only";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import sharp from "sharp";

// Lecture de la page de comédien·ne qu'un agent donne comme lien : titre, description et photos.
// L'adresse vient d'un tiers : on ne lit que des pages publiques (jamais le réseau interne), avec des limites
// de taille, de durée et de redirections.

const MAX_OCTETS_PAGE = 1_500_000;
const MAX_OCTETS_IMAGE = 8 * 1024 * 1024;
const DELAI_MS = 7000;
const MAX_REDIRECTIONS = 3;
const AGENT_UTILISATEUR = "Mozilla/5.0 (compatible; BookingExtras/1.0)";

// ----- Garde-fou : adresses internes interdites -----

function ipv4Interdite(a: number, b: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 || // multicast, réservé, diffusion
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || // lien local, dont les métadonnées cloud
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

/** Vrai pour toute adresse IP qui n'est pas une adresse publique (boucle locale, réseau privé, lien local…). */
export function adresseInterdite(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return ipv4Interdite(a, b);
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    const mappee = /^::ffff:(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(v);
    if (mappee) return ipv4Interdite(Number(mappee[1]), Number(mappee[2]));
    if (v === "::" || v === "::1") return true;
    const premier = parseInt(v.split(":")[0] || "0", 16);
    return (
      (premier & 0xfe00) === 0xfc00 || // fc00::/7 privé
      (premier & 0xffc0) === 0xfe80 || // fe80::/10 lien local
      (premier & 0xff00) === 0xff00 || // multicast
      v.startsWith("64:ff9b:") || // NAT64
      v.startsWith("::ffff:") // autre forme d'IPv4 inscrite : on refuse par prudence
    );
  }
  return true;
}

/** Adresse que l'on accepte de lire : http(s), sans identifiants, ports usuels, pas d'hôte interne. */
export function urlAutorisee(u: URL): boolean {
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  if (u.port && u.port !== "80" && u.port !== "443") return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h || h === "localhost" || /\.(local|localhost|internal|lan|home|corp)$/.test(h)) return false;
  if (net.isIP(h)) return !adresseInterdite(h);
  return h.includes(".");
}

// Résolution vérifiée au moment même de la connexion : une adresse qui change entre le contrôle et l'appel
// (« DNS rebinding ») ne peut pas mener vers le réseau interne.
function resoudreSansReseauInterne(
  hostname: string,
  options: dns.LookupOptions,
  rappel: (err: NodeJS.ErrnoException | null, adresse: string | dns.LookupAddress[], famille?: number) => void
) {
  dns.lookup(hostname, { all: true }, (err, adresses) => {
    if (err) return rappel(err, "");
    if (!adresses.length || adresses.some((a) => adresseInterdite(a.address))) {
      return rappel(Object.assign(new Error("Adresse interne refusée"), { code: "EBLOCKED" }), "");
    }
    if (options.all) return rappel(null, adresses);
    return rappel(null, adresses[0].address, adresses[0].family);
  });
}

type Telechargement = { octets: Buffer; type: string; urlFinale: string };

async function telecharger(url: string, maxOctets: number, accept: string): Promise<Telechargement | { error: string }> {
  let courante = url;
  for (let saut = 0; saut <= MAX_REDIRECTIONS; saut++) {
    let u: URL;
    try {
      u = new URL(courante);
    } catch {
      return { error: "Adresse illisible." };
    }
    if (!urlAutorisee(u)) return { error: "Cette adresse n'est pas une page publique." };
    const reponse = await new Promise<{ status: number; location?: string; type: string; octets?: Buffer } | { error: string }>((resolve) => {
      const client = u.protocol === "https:" ? https : http;
      const req = client.request(
        u,
        {
          method: "GET",
          timeout: DELAI_MS,
          lookup: resoudreSansReseauInterne as unknown as net.LookupFunction,
          headers: { "user-agent": AGENT_UTILISATEUR, accept, "accept-encoding": "identity", "accept-language": "fr,en;q=0.7" },
        },
        (res) => {
          const status = res.statusCode ?? 0;
          const type = String(res.headers["content-type"] ?? "").toLowerCase();
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            return resolve({ status, location: String(res.headers.location), type });
          }
          if (status < 200 || status >= 300) {
            res.resume();
            return resolve({ error: status === 403 || status === 401 ? "Le site refuse l'accès aux robots." : `Le site répond « ${status} ».` });
          }
          const morceaux: Buffer[] = [];
          let total = 0;
          res.on("data", (c: Buffer) => {
            total += c.length;
            if (total > maxOctets) {
              req.destroy();
              resolve({ error: "Fichier trop volumineux." });
              return;
            }
            morceaux.push(c);
          });
          res.on("end", () => resolve({ status, type, octets: Buffer.concat(morceaux) }));
          res.on("error", () => resolve({ error: "Lecture interrompue." }));
        }
      );
      req.on("timeout", () => {
        req.destroy();
        resolve({ error: "Le site met trop de temps à répondre." });
      });
      req.on("error", (e: NodeJS.ErrnoException) =>
        resolve({ error: e.code === "EBLOCKED" ? "Cette adresse n'est pas une page publique." : "Le site est injoignable." })
      );
      req.end();
    });
    if ("error" in reponse) return reponse;
    if (reponse.location) {
      courante = new URL(reponse.location, u).toString();
      continue;
    }
    return { octets: reponse.octets ?? Buffer.alloc(0), type: reponse.type, urlFinale: courante };
  }
  return { error: "Trop de redirections." };
}

// ----- Analyse de la page (fonctions pures) -----

export type PageComedien = {
  titre: string | null;
  description: string | null;
  site: string | null;
  images: string[];
  /** Titres de la page (h1, h2), où figure presque toujours le nom de la personne. */
  entetes: string[];
  /** Texte visible de la page (début), pour retrouver un nom cité plus bas. */
  texte: string;
};

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decoder(t: string): string {
  return t
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      }
      return ENTITES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function attributs(balise: string): Record<string, string> {
  const res: Record<string, string> = {};
  for (const m of balise.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    res[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return res;
}

// Images qui ne sont jamais la photo d'une personne : logos, icônes, pixels de suivi, drapeaux…
const IMAGE_A_IGNORER = /\.(svg|gif|ico|bmp)(\?|#|$)|logo|icon|sprite|pixel|spacer|blank|placeholder|badge|flag|emoji|tracking|1x1|banner|banniere|bandeau/i;

/**
 * Sites Wix (beaucoup d'agences, ex. Virtuoz) : la page donne la photo en 6000×9000 (plus de 8 Mo, refusée) et la
 * galerie en vignettes de 150 px (trop petites). On demande à Wix la même photo en 1800 px au plus : une seule
 * adresse par photo, donc plus de doublon entre la grande image et sa vignette.
 */
export function imageWixTailleUtile(u: URL): string | null {
  if (u.hostname !== "static.wixstatic.com") return null;
  const m = /^\/media\/([^/]+\.(?:jpe?g|png|webp))(?:\/|$)/i.exec(u.pathname);
  if (!m) return null;
  return `https://static.wixstatic.com/media/${m[1]}/v1/fit/w_1800,h_1800,q_90/${m[1]}`;
}

/** Titre, description et photos probables (image de partage d'abord, puis les images de la page). */
export function analyserPage(html: string, base: string, maxImages = 12): PageComedien {
  const metas: Record<string, string> = {};
  const candidates: string[] = [];
  const ajouter = (src: string | undefined) => {
    if (!src) return;
    try {
      const u = new URL(decoder(src), base);
      if (u.protocol !== "http:" && u.protocol !== "https:") return;
      if (IMAGE_A_IGNORER.test(u.pathname + u.search)) return;
      const lien = imageWixTailleUtile(u) ?? u.toString();
      if (!candidates.includes(lien)) candidates.push(lien);
    } catch {
      /* adresse d'image illisible : ignorée */
    }
  };
  const premierBloc = html.slice(0, 600_000);
  for (const m of premierBloc.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    const cle = (a.property ?? a.name ?? "").toLowerCase();
    if (cle && a.content != null && !(cle in metas)) metas[cle] = a.content;
    if (["og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"].includes(cle)) ajouter(a.content);
  }
  for (const m of premierBloc.matchAll(/<link\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    if ((a.rel ?? "").toLowerCase() === "image_src") ajouter(a.href);
  }
  for (const m of premierBloc.matchAll(/<img\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    const srcset = a["data-srcset"] ?? a.srcset;
    const plusGrande = srcset
      ?.split(",")
      .map((s) => s.trim().split(/\s+/))
      .filter((p) => p[0])
      .sort((x, y) => (parseInt(y[1] ?? "0", 10) || 0) - (parseInt(x[1] ?? "0", 10) || 0))[0]?.[0];
    ajouter(a["data-src"] ?? a["data-original"] ?? plusGrande ?? a.src);
  }
  const entetes: string[] = [];
  for (const m of premierBloc.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)) {
    const t = decoder(m[1].replace(/<[^>]*>/g, " "));
    if (t && entetes.length < 10) entetes.push(t.slice(0, 200));
  }
  const texte = decoder(
    premierBloc
      .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]*>/g, " ")
  ).slice(0, 50_000);
  const titrePage = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(premierBloc)?.[1];
  const titre = decoder(metas["og:title"] ?? metas["twitter:title"] ?? titrePage ?? "") || null;
  const description = decoder(metas["og:description"] ?? metas["description"] ?? metas["twitter:description"] ?? "") || null;
  const site = decoder(metas["og:site_name"] ?? "") || null;
  return { titre, description: description ? description.slice(0, 400) : null, site, images: candidates.slice(0, maxImages), entetes, texte };
}

const PARTICULES = new Set(["de", "du", "des", "la", "le", "les", "d", "l", "van", "von", "der", "den", "da", "di", "del", "y"]);
const normaliser = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const motsSignificatifs = (t: string) => {
  const mots = normaliser(t).split(" ").filter(Boolean);
  const utiles = mots.filter((m) => !PARTICULES.has(m));
  return utiles.length > 0 ? utiles : mots;
};

/**
 * Vérifie que la page parle bien de cette personne : prénom et nom dans le titre, la description, un titre de page
 * ou l'adresse ; à défaut, « Prénom Nom » (ou « Nom Prénom ») cité dans le texte. Accents, majuscules, tirets et
 * particules (de, du, la…) ne comptent pas.
 */
export function nomSurLaPage(prenom: string, nom: string, page: Pick<PageComedien, "titre" | "description" | "entetes" | "texte">, url: string): boolean {
  const mp = motsSignificatifs(prenom);
  const mn = motsSignificatifs(nom);
  if (mp.length === 0 || mn.length === 0) return false;
  let chemin = "";
  try {
    const u = new URL(url);
    chemin = decodeURIComponent(u.hostname + " " + u.pathname);
  } catch {
    chemin = url;
  }
  const zones = ` ${normaliser([page.titre, page.description, ...page.entetes, chemin].filter(Boolean).join(" "))} `;
  const dans = (haystack: string, mots: string[]) => mots.every((m) => haystack.includes(` ${m} `));
  if (dans(zones, mp) && dans(zones, mn)) return true;
  const corps = ` ${normaliser(page.texte)} `;
  const p = mp.join(" ");
  const n = mn.join(" ");
  return corps.includes(` ${p} ${n} `) || corps.includes(` ${n} ${p} `) || new RegExp(` ${p} (?:[a-z0-9]+ )?${n} `).test(corps) || new RegExp(` ${n} (?:[a-z0-9]+ )?${p} `).test(corps);
}

/** Lit la page et en tire le titre, la description et les adresses des photos. */
export async function lirePage(url: string): Promise<{ page?: PageComedien; urlFinale?: string; error?: string }> {
  const rep = await telecharger(url, MAX_OCTETS_PAGE, "text/html,application/xhtml+xml");
  if ("error" in rep) {
    if (rep.error === "Fichier trop volumineux.") return { error: "Cette page est trop lourde pour être lue : colle plutôt la page du comédien ou de la comédienne." };
    return { error: rep.error };
  }
  if (rep.type && !rep.type.includes("html")) return { error: "Ce lien ne mène pas à une page web." };
  return { page: analyserPage(rep.octets.toString("utf8"), rep.urlFinale), urlFinale: rep.urlFinale };
}

/** Télécharge une photo trouvée sur la page ; renvoie un JPEG (1800 px au plus), ou null si ce n'est pas une vraie photo. */
export async function telechargerPhoto(url: string): Promise<Buffer | null> {
  const rep = await telecharger(url, MAX_OCTETS_IMAGE, "image/jpeg,image/png,image/webp");
  if ("error" in rep || rep.octets.length < 15_000) return null;
  try {
    const image = sharp(rep.octets, { failOn: "none", limitInputPixels: 80_000_000 });
    const meta = await image.metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) return null;
    // Trop petite : vignette, icône ou décor.
    if ((meta.width ?? 0) < 250 || (meta.height ?? 0) < 250) return null;
    return await image.rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  } catch {
    return null;
  }
}
