// Adresse du Casting affiché, avec le volet « 📅 Présentiel » ouvert (journées et créneaux). Côté navigateur seulement.
export function adresseVoletPresentiel(): string {
  const sp = new URLSearchParams(window.location.search);
  sp.delete("journee");
  sp.set("presentiel", "1");
  return `${window.location.pathname}?${sp.toString()}`;
}
