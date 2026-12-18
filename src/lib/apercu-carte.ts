import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Carte d'aperçu des liens partagés (mail, iMessage, WhatsApp) quand le projet n'a pas de photo d'annonce : sans
// image annoncée, Mail et Messages prennent la première photo de la page — sur un lien réal, c'était la photo du
// premier profil proposé (signalé par Loïc le 18/12/2026). La carte affiche seulement le titre, jamais de visage.
// Les textes passent dans l'adresse de l'image, signés : personne ne peut fabriquer une carte avec un autre texte.

const MAX = 120;

function secret(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}

export function nettoyerTexteCarte(texte: string | null | undefined): string {
  return (texte ?? "").replace(/\s+/g, " ").trim().slice(0, MAX);
}

function signature(quoi: string, projet: string): string {
  return createHmac("sha256", secret()).update(`apercu-carte\0${quoi}\0${projet}`).digest("base64url").slice(0, 22);
}

export function urlCarteApercu(quoi: string, projet?: string | null): string | null {
  const q = nettoyerTexteCarte(quoi);
  const p = nettoyerTexteCarte(projet);
  if (!q || !secret()) return null;
  const params = new URLSearchParams({ q });
  if (p) params.set("p", p);
  params.set("s", signature(q, p));
  return `/apercu-lien?${params.toString()}`;
}

export function signatureCarteValide(quoi: string, projet: string, s: string | null): boolean {
  if (!s || !secret()) return false;
  const attendu = Buffer.from(signature(quoi, projet));
  const recu = Buffer.from(s);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}
