// « 📅 Ajouter à mon agenda » (29/12/2026) : la fiche d'agenda (.ics) d'une journée de tournage. Règles pures, sans
// import, pour être testées telles quelles.

// Heure de Paris (celle des convocations) → instant UTC, été comme hiver, quel que soit le fuseau du serveur.
export function parisVersUtc(date: string, heure: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const h = /^(\d{2}):(\d{2})/.exec(heure);
  if (!d || !h) return null;
  const approx = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(h[1]), Number(h[2]));
  const morceaux = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(approx));
  const n = (type: string) => Number(morceaux.find((m) => m.type === type)?.value ?? "0");
  const vuDeParis = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return new Date(approx - (vuDeParis - approx));
}

const texte = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const instant = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
// Lignes pliées (les agendas refusent les lignes trop longues) : la suite commence par une espace.
const plier = (ligne: string) => {
  const lettres = Array.from(ligne);
  const morceaux: string[] = [];
  for (let i = 0; i < lettres.length; i += 60) morceaux.push(lettres.slice(i, i + 60).join(""));
  return morceaux.join("\r\n ");
};

export type JourneeAgenda = {
  // Identifiant stable : rouvrir le lien met à jour l'événement au lieu d'en créer un second.
  uid: string;
  date: string;
  // « 07:30:00 » ou null (heure pas encore fixée → événement sur la journée entière).
  heure: string | null;
  titre: string;
  lieu: string | null;
  description: string;
  maintenant: Date;
};

export function ficheAgenda(j: JourneeAgenda): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(j.date)) return null;
  const debut = j.heure ? parisVersUtc(j.date, j.heure) : null;
  const jour = j.date.replace(/-/g, "");
  const lendemain = new Date(Date.UTC(Number(j.date.slice(0, 4)), Number(j.date.slice(5, 7)) - 1, Number(j.date.slice(8, 10)) + 1))
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, "");
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Booking Extras//Convocation//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${j.uid}@bookingextras.fr`,
    `DTSTAMP:${instant(j.maintenant)}`,
    // Heure de convocation connue : un événement d'une heure, à l'heure où il faut être sur place.
    ...(debut
      ? [`DTSTART:${instant(debut)}`, `DTEND:${instant(new Date(debut.getTime() + 60 * 60 * 1000))}`]
      : [`DTSTART;VALUE=DATE:${jour}`, `DTEND;VALUE=DATE:${lendemain}`]),
    `SUMMARY:${texte(j.titre)}`,
    ...(j.lieu ? [`LOCATION:${texte(j.lieu)}`] : []),
    `DESCRIPTION:${texte(j.description)}`,
    // Rappel la veille.
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${texte(j.titre)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lignes.map(plier).join("\r\n") + "\r\n";
}
