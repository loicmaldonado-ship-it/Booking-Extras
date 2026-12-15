// Image d'aperçu d'une vidéo, tirée dans le navigateur (16/12/2026, bac du présentiel) : une vignette noire obligeait à
// lancer chaque vidéo pour savoir qui était dessus. On prend l'image vers 1,5 s (la personne est en place) et on la
// réduit à 480 px : quelques dizaines de Ko, envoyées à côté de la vidéo.

const INSTANT_S = 1.5;

export function imageDeVideo(source: File | string, { largeur = 480, delaiMs = 20000 } = {}): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    let fini = false;
    const terminer = (image: Blob | null) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      video.removeAttribute("src");
      video.load();
      if (typeof source !== "string") URL.revokeObjectURL(url);
      resolve(image);
    };
    const minuteur = setTimeout(() => terminer(null), delaiMs);

    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    // Vidéo du stockage : sans « anonymous », l'image serait refusée par le navigateur au moment de la lire.
    if (typeof source === "string") video.crossOrigin = "anonymous";
    video.onloadedmetadata = () => {
      const duree = Number.isFinite(video.duration) ? video.duration : 0;
      video.currentTime = duree > 0 ? Math.min(INSTANT_S, duree * 0.3) : 0.1;
    };
    video.onseeked = () => {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) return terminer(null);
      const k = Math.min(1, largeur / Math.max(w, h));
      const toile = document.createElement("canvas");
      toile.width = Math.round(w * k);
      toile.height = Math.round(h * k);
      const ctx = toile.getContext("2d");
      if (!ctx) return terminer(null);
      try {
        ctx.drawImage(video, 0, 0, toile.width, toile.height);
        toile.toBlob((image) => terminer(image), "image/jpeg", 0.78);
      } catch {
        terminer(null);
      }
    };
    video.onerror = () => terminer(null);
    video.src = url;
  });
}

// Envoi direct navigateur → stockage, sur une adresse d'envoi préparée par le serveur (comme les vidéos).
export async function envoyerImage(slot: { bucket: string; path: string; token: string }, image: Blob): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !cle) return false;
  const chemin = `${slot.bucket}/${slot.path.split("/").map(encodeURIComponent).join("/")}`;
  try {
    const r = await fetch(`${base}/storage/v1/object/upload/sign/${chemin}?token=${encodeURIComponent(slot.token)}`, {
      method: "PUT",
      headers: { apikey: cle, Authorization: `Bearer ${cle}`, "x-upsert": "true", "content-type": "image/jpeg", "cache-control": "max-age=3600" },
      body: image,
    });
    return r.ok;
  } catch {
    return false;
  }
}
