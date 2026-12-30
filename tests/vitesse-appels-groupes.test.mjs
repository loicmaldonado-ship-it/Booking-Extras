// Vitesse (12/12/2026, Loïc : « Le site est lent essaye d'améliorer ça »). Mesuré en local avec 20 ms par appel à la
// base : le temps d'une page suit le nombre d'appels faits L'UN APRÈS L'AUTRE. Ces tests gardent ce qui a été regroupé,
// les préchargements réservés aux liens visés, et les relevés automatiques sortis de la file des enregistrements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const lire = (chemin) => readFileSync(join(racine, chemin), 'utf8');
function fichiers(dossier, suffixes, trouve = []) {
  for (const nom of readdirSync(join(racine, dossier))) {
    const chemin = join(dossier, nom);
    if (statSync(join(racine, chemin)).isDirectory()) fichiers(chemin, suffixes, trouve);
    else if (suffixes.some((s) => nom.endsWith(s))) trouve.push(chemin);
  }
  return trouve;
}

test('session : les projets du compte sont demandés en même temps que la vérification de session', () => {
  const session = lire('src/lib/auth/session.ts');
  // Lancés après la vérification du jeton, avant d'attendre la réponse de la base.
  assert.match(
    session,
    /if \(typeof claimsData\?\.claims\?\.sub !== "string"\) return null;[\s\S]{0,500}const projetsDemandes = liensProjetsDe\(claimsData\.claims\.sub\);[\s\S]{0,200}await supabase\.rpc\("session_equipe"\)/
  );
  // Session refusée : la fiche n'est pas rendue, la liste n'est donc jamais lue.
  assert.match(session, /if \(sessionError \|\| !etat\) return null;/);
  assert.match(session, /liensDejaDemandes\.set\(fiche, projetsDemandes\);\s+return fiche;/);
  // getAccessibleProjetIds reprend cette lecture ; le mode support garde son propre chemin, avant.
  assert.match(
    session,
    /if \(supportChefId\) return accessibleProjetIdsFor\(supportChefId, "chef"\);\s+const dejaDemandes = liensDejaDemandes\.get\(profile\);\s+if \(dejaDemandes\) return idsAccessibles\(await dejaDemandes, profile\.role\);/
  );
  // Même règle qu'avant : chef·fe = ses projets + ceux partagés ; assistant·e = seulement ceux où elle est invitée.
  assert.match(session, /return role === "chef" \? Array\.from\(new Set\(\[\.\.\.liens\.possedes, \.\.\.liens\.invites\]\)\) : liens\.invites;/);
});

test('Casting : le projet part avec la première vague, liens, photos et équipes avec la seconde', () => {
  const page = lire('src/app/casting/page.tsx');
  assert.match(page, /\] = await Promise\.all\(\[\s+supabase\.from\("projets"\)\.select\("nom, confidentiel"\)\.eq\("id", currentProjetId\)\.single\(\),\s+getCastingRoles\(currentProjetId\),/);
  // Une seule attente après la première vague (plus de lecture isolée entre les deux).
  const apres = page.slice(page.indexOf('getRetourReel(currentProjetId),'));
  assert.equal((apres.slice(0, apres.indexOf('const vignetteByEntry')).match(/await Promise\.all\(/g) ?? []).length, 2); // la vague + les 4 lectures d'un lien
  assert.match(page, /getHomonymesEntrees\([\s\S]{0,200}Promise\.all\(\s+\[categorie, null\]\.map\(async \(cat\) => \{/);
  assert.match(page, /idsComediens\.length > 0\s+\? supabase\.from\("figurants"\)\.select\("id, comedien_pool_id"\)\.in\("id", idsComediens\)/);
  // La règle « comédien·ne d'une autre équipe : on ne peut pas lui écrire » est toujours appliquée, sauf compte propriétaire.
  assert.match(page, /const idsComediens = isOwner\(profile\) \? \[\] : /);
  assert.match(page, /for \(const e of entries\) if \(autres\.has\(e\.figurant_id\)\) e\.hors_equipe = true;/);
});

test('tableau de bord : le panneau des notifications part tout de suite et ne retarde plus le reste', () => {
  const page = lire('src/app/page.tsx');
  assert.match(page, /const panneauDemande = getNotificationsPanel\(\);\s+const \[\{ data: projets \}, \{ data: annoncesRaw \}, \{ data: journeesRaw \}\] = await Promise\.all\(/);
  assert.match(page, /const \[\{ data: candidaturesRaw \}, cartes, bookingsRaw, panneau\] = await Promise\.all\(/);
});

test('Bookings et Essayages : compteurs des onglets demandés dès que le projet est connu', () => {
  const entete = lire('src/components/bookings/entete-projet.tsx');
  assert.match(entete, /const compteursOnglets = cache\(\(projetId: string, voitBookings: boolean, voitEssayages: boolean\) =>/);
  assert.match(entete, /await compteursOnglets\(projetId, voitBookings, voitEssayages\)/);
  assert.match(lire('src/app/bookings/documents/page.tsx'), /const profile = await getCurrentProfile\(\);\s+prechargerEnteteProjet\(projet_id, profile\);/);
  assert.match(lire('src/app/essayages/page.tsx'), /prechargerEnteteProjet\(currentProjetId, profile\);\s+const \{ data: projet \} = await supabase/);
  // Entrée de Bookings : fiche du projet et journées lues ensemble, après la vérification d'accès.
  const bookings = lire('src/app/bookings/page.tsx');
  assert.ok(bookings.indexOf('!accessibleIds.includes(currentProjetId)') < bookings.indexOf('const journeesDemandees ='));
  assert.match(bookings, /const journeesDemandees = onglet === "journees" \? getJournees\(currentProjetId\) : null;/);
  assert.match(bookings, /const journees = await \(journeesDemandees \?\? getJournees\(currentProjetId\)\);/);
});

test('journée de Bookings : la signature part tout de suite et n’est attendue qu’avec la deuxième vague', () => {
  const page = lire('src/app/bookings/documents/page.tsx');
  assert.match(page, /const signatureDemandee = getProjetSignatureOrOwnerName\(supabase, projet_id\);/);
  assert.match(page, /getUnreviewedReplies\(projet_id, figurantIds\),\s+signatureDemandee,\s+\]\);/);
});

test('changement de page : plus d’écran d’attente gris (300 ms minimum), un trait de chargement et l’onglet cliqué allumé', () => {
  // L'écran d'attente de toute l'appli restait affiché au moins 300 ms, même quand la page était prête avant.
  assert.throws(() => lire('src/app/loading.tsx'));
  const lien = lire('src/components/ui/lien.tsx');
  assert.match(lien, /const \{ pending \} = useLinkStatus\(\);\s+return pending \? <TraitChargement \/> : null;/);
  assert.match(lien, /\{avecFleche\(children\)\}\s+<TemoinLien \/>/);
  // Jamais par le seul mouvement ni la seule couleur : annoncé aux lecteurs d'écran, fixe si les animations sont réduites.
  assert.match(lien, /className="trait-chargement" role="progressbar" aria-label="Chargement de la page"/);
  const css = lire('src/app/globals.css');
  assert.match(css, /\.trait-chargement \{[^}]*position: fixed;[^}]*animation: trait-apparait 1ms linear 120ms forwards;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s+\.trait-chargement > span \{ animation: none; width: 100%; \}/);
  // Lanceur de sections (touche M) : même trait, le changement de page n'y passe pas par un lien.
  const shell = lire('src/components/app-shell.tsx');
  assert.match(shell, /allerVers\(\(\) => router\.push\(lienSection\(href\)\)\);/);
  assert.match(shell, /\{enRoute && <TraitChargement \/>\}/);
  // Barre de sections : l'onglet cliqué prend tout de suite la forme de l'onglet ouvert ; la section réellement
  // ouverte reste annoncée comme telle.
  const nav = lire('src/components/navigation-rapide.tsx');
  assert.match(nav, /const affichee = choix && choix\.depuis === courante \? choix\.href : courante;/);
  assert.match(nav, /const ici = e\.href === affichee;/);
  assert.match(nav, /aria-current=\{ouverte \? "page" : undefined\}/);
  assert.match(nav, /if \(!ouverte && clic\.button === 0 && !clic\.metaKey && !clic\.ctrlKey && !clic\.shiftKey && !clic\.altKey\) \{\s+setChoix\(\{ href: e\.href, depuis: courante \}\);/);
});

test('liens : rien n’est préchargé tant que le lien n’est pas visé, et tout le site passe par ce lien', () => {
  const lien = lire('src/components/ui/lien.tsx');
  assert.match(lien, /prefetch=\{prefetch \?\? \(vise \? null : false\)\}/);
  for (const geste of ['onMouseEnter', 'onTouchStart', 'onFocus']) {
    assert.match(lien, new RegExp(`${geste}=\\{\\(e\\) => \\{\\s+setVise\\(true\\);\\s+${geste}\\?\\.\\(e\\);`), geste);
  }
  // Le lien de Next n'est importé qu'ici : ailleurs, il précharge chaque lien affiché à l'écran.
  const fautifs = fichiers('src', ['.tsx', '.ts']).filter((f) => f !== 'src/components/ui/lien.tsx' && /from ["']next\/link["']/.test(lire(f)));
  assert.deepEqual(fautifs, [], 'importer Link depuis "@/components/ui/lien"');
});

test('relevés automatiques : simples demandes, hors de la file des actions serveur, à l’arrêt en arrière-plan quand le son est coupé', () => {
  const route = lire('src/app/api/releve/route.ts');
  assert.match(route, /if \(quoi === "cloche"\) \{\s+const \{ rangement, unreadCount \} = await getNotificationsPanel\(\);/);
  assert.match(route, /if \(quoi === "presence"\) return NextResponse\.json\(await fetchMyTeamPresence\(\)/);
  // Fenêtre d'équipe : lecture (qui marque comme vu) avant le comptage, requête d'un autre site refusée.
  assert.match(route, /if \(origine && origine !== request\.nextUrl\.origin\) \{\s+return NextResponse\.json\(\{ error: "Requête refusée\." \}, \{ status: 403/);
  assert.match(route, /return NextResponse\.json\(\{ lu, etat: await etatEquipe\(\) \}/);
  assert.match(route, /"Cache-Control": "private, no-store"/);

  const client = lire('src/lib/releve-client.ts');
  assert.match(client, /redirect: "manual"/); // session expirée : la page de connexion n'est pas prise pour une réponse
  assert.match(client, /if \(!reponse\.ok\) return null;/);

  const cloche = lire('src/components/notifications-bell.tsx');
  assert.match(cloche, /const panel = await releverCloche\(\);\s+if \(!panel\) return;/);
  assert.doesNotMatch(cloche, /getNotificationsPanel/);
  // Onglet caché : relevé seulement si le son est activé (13/12/2026, « fais sonner même quand l'onglet est caché »).
  assert.match(cloche, /setInterval\(\(\) => \{\s+if \(releveUtile\(\)\) refresh\(\);\s+\}, POLL_INTERVAL_MS\)/);
  assert.match(lire('src/lib/son-notifs.ts'), /return !document\.hidden \|\| sonActif\(\);/);
  assert.match(cloche, /document\.addEventListener\("visibilitychange", auRetour\)/);

  const presence = lire('src/components/team-presence-strip.tsx');
  assert.match(presence, /if \(document\.hidden\) return;[^\n]*\n\s+const data = await releverPresence\(\);/);
  assert.doesNotMatch(presence, /fetchMyTeamPresence/);

  // Repère « nouveau » du bouton Activité et relève des mails (qui peut durer plusieurs secondes) : même chemin.
  assert.match(route, /if \(quoi === "activite"\) \{/);
  assert.match(route, /if \(corps\?\.quoi === "mails"\) \{\s+if \(typeof corps\.projetId !== "string" \|\| !corps\.projetId\) \{/);
  assert.match(route, /return NextResponse\.json\(await releverReponsesAuto\(corps\.projetId\)/);
  const messages = lire('src/components/messages/messages-journee.tsx');
  assert.match(messages, /const res = await releverMails\(projetId\);/);
  assert.doesNotMatch(messages, /releverReponsesAuto/);
  // À l'ouverture, la page n'est rechargée que si la relève a trouvé du nouveau.
  assert.match(messages, /if \(!aLOuverture \|\| res\.nouvelles > 0\) router\.refresh\(\);/);

  const fenetre = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.match(fenetre, /const releve = await releverEquipe\(vu\.ouverte && !cache \? \{ lire: vu\.onglet, cle: vu\.cle \} : null\);/);
  // La relève périodique ne passe plus par les actions ; l'ouverture d'un fil par la personne, si.
  const releve = fenetre.slice(fenetre.indexOf('async function relever()'), fenetre.indexOf('const depart = setTimeout(relever, 0)'));
  assert.doesNotMatch(releve, /await (lireFil|lireRappels|etatEquipe)\(/);
});

// Corps d'une action serveur exportée, de sa déclaration à son accolade fermante.
function corpsAction(source, nom) {
  const debut = source.search(new RegExp(`export async function ${nom}\\b`));
  assert.notEqual(debut, -1, `${nom} introuvable`);
  return source.slice(debut, source.indexOf('\n}\n', debut));
}

test('enregistrements : la page est relue une seule fois, par l’action — plus de second rechargement côté navigateur', () => {
  // Mesuré : un clic « Visible » dans le Casting partait deux fois chercher la page entière (la réponse de l'action,
  // puis router.refresh()). L'action fait déjà relire la page ; le rechargement en plus doublait le travail du serveur.
  const carte = lire('src/components/casting/casting-entry-manage-card.tsx');
  const liste = lire('src/components/casting/casting-roles-liste.tsx');
  const section = (lire('src/components/casting/casting-role-section.tsx') + lire('src/components/casting/actions-selection-role.tsx'));
  assert.doesNotMatch(carte, /router\.refresh\(\)/);
  assert.doesNotMatch(liste, /router\.refresh\(\)/);
  // Restent, dans un rôle, les rechargements qui suivent un envoi ou un placement en présentiel (autres pages touchées).
  assert.equal(section.match(/router\.refresh\(\)/g)?.length, 3);
  assert.doesNotMatch(section, /await (updateCastingRoleVisiblePartage|updateAllCastingEntriesVisiblePartage|setCastingRolePosition|deleteCastingRole|updateCastingEntriesStatutBulk)\([^\n]*\n(?:[^\n]*\n){0,5}?\s+router\.refresh\(\)/);

  // Garde-fou : chaque action dont le rechargement a été retiré doit continuer à faire relire la page.
  const actionsCasting = lire('src/lib/casting/actions.ts');
  for (const nom of ['addCastingPhoto', 'reprendrePhotoPourRole', 'deleteCastingPhoto', 'removeCastingVideo', 'updateCastingVideoLabel',
    'setCastingVideoPosition', 'addCastingVideo', 'deplacerCastingEntry', 'ajouterPhotoCarteCasting', 'choisirVignetteCasting',
    'deleteCastingEntry', 'updateCastingEntryStatut', 'updateCastingEntryMode', 'updateCastingEntryVisiblePartage',
    'updateCastingEntriesStatutBulk', 'deleteCastingRole', 'updateCastingRoleVisiblePartage', 'updateAllCastingEntriesVisiblePartage',
    'setCastingRolePosition', 'updateCastingRolesVisiblePartage']) {
    assert.match(corpsAction(actionsCasting, nom), /revalidatePath\("\/casting"\)/, `${nom} doit faire relire le Casting`);
  }
  assert.match(corpsAction(lire('src/lib/figurants/actions.ts'), 'updateFigurantAgent'), /revalidatePath\("\/casting"\)/);
  const onglets = lire('src/lib/casting/onglet-actions.ts');
  for (const nom of ['rangerRoles', 'renommerOnglet', 'supprimerOnglet']) assert.match(corpsAction(onglets, nom), /revalidatePath\("\/casting"\)/);
  assert.match(corpsAction(lire('src/lib/casting/agents-actions.ts'), 'ouvrirRolesAuxAgents'), /revalidatePath\("\/casting"\)/);

  // Écran possiblement dépassé (déjà retiré par un·e collègue, enregistrement à moitié fait) : l'action fait relire aussi.
  for (const [nom, sortie] of [['deleteCastingEntry', /if \(!entry\) \{/], ['deleteCastingRole', /if \(!role\) \{/],
    ['updateCastingEntriesStatutBulk', /updated\.length !== validated\.ids\.length\) \{/], ['deplacerCastingEntry', /modifie\.length === 0\) \{/]]) {
    const corps = corpsAction(actionsCasting, nom);
    const suite = corps.slice(corps.search(sortie));
    assert.match(suite.split('\n').slice(1, 3).join('\n'), /revalidatePath\("\/casting"\);[^\n]*\n\s+return \{/, `${nom} : sortie sans relecture`);
  }

  // Bookings : une ligne modifiée, une réponse cochée, une indemnité ou une majoration posée — même règle.
  const table = lire('src/components/bookings/bookings-table.tsx');
  assert.match(table, /const result = await bulkUpdateBookings\(\[id\], changes\);\s+if \(result\.error\) setRowError\(\{ id, message: result\.error \}\);\s+\}\);/);
  assert.doesNotMatch(table, /await toggleMessageRepondu\(messageId, value\);[^\n]*\n[^\n]*\n\s+router\.refresh\(\)/);
  const actionsBookings = lire('src/lib/bookings/actions.ts');
  for (const nom of ['bulkUpdateBookings', 'resetConvocationEnvoyee']) assert.match(corpsAction(actionsBookings, nom), /revalidatePath\("\/bookings\/documents"\)/);
  assert.match(corpsAction(lire('src/lib/figurants/messages-actions.ts'), 'toggleMessageRepondu'), /revalidatePath\("\/bookings\/documents"\)/);
  assert.match(corpsAction(lire('src/lib/indemnites/actions.ts'), 'applyIndemniteToBookings'), /revalidatePath\("\/bookings\/documents"\)/);
  assert.match(corpsAction(lire('src/lib/bareme/actions.ts'), 'applyMajorationToBookings'), /revalidatePath\("\/bookings\/documents"\)/);

  // Candidatures : étiquettes et rangement d'une carte.
  const rangement = lire('src/components/candidatures/rangement-carte.tsx');
  assert.doesNotMatch(rangement, /await setCandidatureOnglet\(candidatureId, id\);[^\n]*\n[^\n]*\n[^\n]*router\.refresh\(\)/);
  assert.match(corpsAction(lire('src/lib/candidatures/actions.ts'), 'setCandidatureOnglet'), /revalidatePath\("\/candidatures"\)/);
  assert.match(corpsAction(lire('src/lib/candidatures/etiquettes.ts'), 'setEtiquettesBulk'), /revalidatePath\("\/candidatures"\)/);
});

test('fenêtre d’équipe : repliée, elle ne relève qu’une fois à l’ouverture d’une page', () => {
  const fenetre = lire('src/components/equipe-fil/fenetre-equipe.tsx');
  assert.match(fenetre, /const filSuivi = ouverte \? cle : null;/);
  // `afficherFil` est une fonction stable (useCallback sans dépendance) : elle ne relance pas la relève.
  assert.match(fenetre, /\}, \[ouverte, onglet, filSuivi, afficherFil\]\);/);
  assert.match(fenetre, /const afficherFil = useCallback\(\(fil: FilLuEquipe\) => \{[\s\S]*?\}, \[\]\);/);
});
