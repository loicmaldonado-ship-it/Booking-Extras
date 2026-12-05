// Copie un texte dans le presse-papiers, y compris quand il n'est connu qu'après une attente (requête au serveur).
// Safari n'autorise l'écriture que dans le geste du clic : après un « await », writeText est refusé. On passe donc par
// ClipboardItem, qui accepte une promesse du texte et la lit une fois le geste déjà enregistré.
// À appeler directement depuis le gestionnaire de clic (avant tout await).
export async function copierTexte(texte: string | Promise<string>): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function") {
    const contenu = Promise.resolve(texte).then((t) => new Blob([t], { type: "text/plain" }));
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": contenu })]);
    return;
  }
  await navigator.clipboard.writeText(await texte);
}
