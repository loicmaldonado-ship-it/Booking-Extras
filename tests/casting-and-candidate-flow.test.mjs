import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("creating a role keeps the PDF outside of the create Server Action", () => {
  const page = read("src/components/casting/casting-role-form.tsx");
  const actions = read("src/lib/casting/actions.ts");
  const createBlock = actions.split("export async function createCastingRole(")[1].split("export async function updateCastingRoleCalibration(")[0];
  assert.match(page, /data\.delete\("pdf"\)/);
  assert.match(page, /fetch\(`\/casting\/roles\/\$\{roleId\}\/pdf`/);
  assert.doesNotMatch(createBlock, /uploadRolePdfIfProvided/);
  assert.match(createBlock, /roleId: inserted\.id/);
});

test("PDF upload requires project access and validates actual PDF content", () => {
  const route = read("src/app/casting/roles/[roleId]/pdf/route.ts");
  assert.match(route, /export async function POST/);
  assert.match(route, /getCurrentProfile/);
  assert.match(route, /checkProjetAccess\(role\.projet_id\)/);
  assert.match(route, /validatePdfUpload\(pdf\)/);
  assert.match(route, /from\("casting-role-documents"\)/);
  assert.match(route, /remove\(\[path\]\)/);
});

test("the Casting page guides new users and hides irrelevant empty-state controls", () => {
  const casting = read("src/app/casting/page.tsx");
  assert.match(casting, /Aucun casting dans/);
  // « Créer un rôle » (et l'import) vit dans la liste des rôles, qui reçoit le projet et la catégorie ouverte.
  assert.match(casting, /<CastingRolesListe\s+projetId=\{currentProjetId\}\s+categorie=\{categorie\}/);
  assert.match(read("src/components/casting/casting-roles-liste.tsx"), /<NewCastingRoleCard\s+projetId=\{projetId\}\s+categorie=\{categorie\}/);
  assert.match(casting, /roles\.length > 0 && \[liensCategorie, lienTout\]\.map/);
  assert.match(read("src/components/casting/new-casting-role-card.tsx"), /Créer un rôle/);
});

test("candidate history belongs to the signed-in candidate and hides staff tri", () => {
  const compte = read("src/app/compte/page.tsx");
  assert.match(compte, /getCurrentFigurant\(\)/);
  assert.match(compte, /eq\("figurant_id", session\.id\)/);
  assert.match(compte, /Mes candidatures/);
  assert.match(compte, /projetNomPublic\(annonce\.projets/);
  assert.match(compte, /Candidature reçue/);
  assert.doesNotMatch(compte, /c\.statut/);
});

test('calibrage d’un rôle : fenêtre rangée en blocs, champs agents seulement si ouvert, Entrée ajoute une photo', () => {
  const form = readFileSync(new URL('../src/components/casting/casting-role-form.tsx', import.meta.url), 'utf8');
  for (const titre of ['Le rôle', "Ce qu'on demande aux candidat·es", 'Document du rôle', 'Qui voit le rôle']) {
    assert.ok(form.includes(`<Bloc titre="${titre}"`), titre);
  }
  assert.match(form, /<div hidden=\{!ouvertAgents\}/, 'champs agents masqués mais toujours envoyés');
  assert.match(form, /if \(e\.key === "Enter"\) \{\s+e\.preventDefault\(\);\s+addLabel\(\);/);
  assert.match(form, /<details open=\{!!role\?\.message_corps\}/);
  for (const champ of ['nom', 'categorie_cachet', 'mode', 'date_tournage', 'date_tournage_fin', 'date_limite_envoi', 'nb_videos', 'questions', 'photo_label', 'demande_bande_demo', 'pdf', 'visible_partage', 'ouvert_agents', 'agents_age', 'agents_sequence', 'agents_description', 'agents_repliques', 'message_corps']) {
    assert.ok(form.includes(`name="${champ}"`), `champ ${champ} toujours envoyé`);
  }
  const section = (readFileSync(new URL('../src/components/casting/casting-role-section.tsx', import.meta.url), 'utf8') + readFileSync(new URL('../src/components/casting/actions-selection-role.tsx', import.meta.url), 'utf8'));
  assert.match(section, /<Modale titre=\{`⚙️ Calibrer « \$\{role\.nom\} »`\}/);
});

test('casting : comédien·ne d’une autre équipe signalé·e avant l’envoi, au lieu de « Profil introuvable »', () => {
  const page = readFileSync(new URL('../src/app/casting/page.tsx', import.meta.url), 'utf8');
  // Lecture regroupée avec la dernière vague de la page (vitesse, 12/12/2026) ; jamais pour le compte propriétaire.
  assert.match(page, /const idsComediens = isOwner\(profile\) \? \[\] : /);
  assert.match(page, /if \(idsComediens\.length > 0\) \{\s+const pool = comedienPoolIdFor\(profile\);/);
  assert.match(page, /f\.comedien_pool_id !== pool/);
  assert.match(page, /e\.hors_equipe = true/);
  const section = (readFileSync(new URL('../src/components/casting/casting-role-section.tsx', import.meta.url), 'utf8') + readFileSync(new URL('../src/components/casting/actions-selection-role.tsx', import.meta.url), 'utf8'));
  assert.match(section, /function joignable\(entry: CastingEntry\) \{\s+return !entry\.hors_equipe && /);
  assert.match(section, /disabled=\{!joignable\(e\) \|\|/);
  assert.match(section, /selected\.has\(e\.id\) && e\.figurants && !e\.hors_equipe/, 'pas de texto non plus');
  assert.match(section, /Rattacher à mon équipe/);
  const messaging = readFileSync(new URL('../src/lib/candidats/messaging.ts', import.meta.url), 'utf8');
  assert.match(messaging, /fiche\?\.est_comedien \? MESSAGE_COMEDIEN_AUTRE_EQUIPE : "Profil introuvable\."/);
});

test('annonces + candidatures fusionnées (proposition A) : l’annonce s’ouvre sur ses candidatures, détail replié, modifier en fenêtre', () => {
  const lireF = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const cand = lireF('src/app/candidatures/page.tsx');
  assert.match(cand, /if \(hasSectionAccess\(profile, "\/annonces"\)\) redirect\(/, 'liste → /annonces');
  assert.match(cand, /<details className="group rounded-2xl border-2 border-border-strong bg-ink shadow-sm">/);
  assert.match(cand, /<ModifierAnnonceFenetre annonce=\{annonceComplete\}/);
  const fenetre = lireF('src/components/annonces/modifier-annonce-fenetre.tsx');
  assert.match(fenetre, /retour=\{`\/candidatures\?annonce_id=\$\{annonce\.id\}`\}/);
  const actions = lireF('src/lib/annonces/actions.ts');
  assert.match(actions, /redirect\(retour === `\/candidatures\?annonce_id=\$\{id\}` \? retour : `\/annonces\/\$\{id\}`\)/, 'pas de redirection ouverte');
  const liste = lireF('src/app/annonces/page.tsx');
  assert.match(liste, /accesCandidatures \? `\/candidatures\?annonce_id=\$\{id\}` : `\/annonces\/\$\{id\}`/);
  assert.match(liste, /\.is\("envoyee_en_booking_le", null\)/, 'mêmes comptes que le classeur');
  const shell = lireF('src/components/app-shell.tsx');
  assert.match(shell, /item\.href !== "\/candidatures" \|\| !hasSectionAccess\(profile, "\/annonces"\)/);
});
