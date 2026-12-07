// Lecture de la page de comédien·ne donnée par un agent : jamais le réseau interne, et les bonnes photos retenues.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/casting/page-comedien.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const realRequire = createRequire(import.meta.url);
const lib = {};
new Function('require', 'exports', code)((n) => (n === 'server-only' ? {} : n === 'sharp' ? () => ({}) : realRequire(n)), lib);

test('adresses internes refusées : boucle locale, réseaux privés, métadonnées cloud, IPv6 locales', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.3.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fc00::1', 'fd12:3456::1', '::ffff:127.0.0.1', '::ffff:10.1.2.3', 'pas-une-ip']) {
    assert.equal(lib.adresseInterdite(ip), true, ip);
  }
});

test('adresses publiques acceptées', () => {
  for (const ip of ['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111']) {
    assert.equal(lib.adresseInterdite(ip), false, ip);
  }
});

test('adresse de page : http(s) seulement, pas d\'identifiants, ports usuels, pas d\'hôte interne', () => {
  const ok = (u) => lib.urlAutorisee(new URL(u));
  assert.equal(ok('https://www.exemple.fr/comedien/lea'), true);
  assert.equal(ok('http://exemple.fr:80/x'), true);
  for (const u of ['ftp://exemple.fr/x', 'file:///etc/passwd', 'https://user:mdp@exemple.fr/', 'https://exemple.fr:8080/', 'http://localhost/', 'http://localhost:3000/', 'http://127.0.0.1/', 'http://[::1]/', 'http://169.254.169.254/latest/meta-data/', 'http://serveur.internal/', 'http://imprimante.local/', 'http://intranet/', 'http://10.0.0.1/']) {
    assert.equal(ok(u), false, u);
  }
});

test('lirePage : une adresse interne n\'est jamais appelée', async () => {
  for (const u of ['http://127.0.0.1:9/', 'http://localhost/', 'http://169.254.169.254/', 'file:///etc/passwd']) {
    const res = await lib.lirePage(u);
    assert.match(res.error, /pas une page publique/, u);
  }
});

const HTML = `<!doctype html><html><head>
<title>Léa Martin &amp; co | Agence</title>
<meta property="og:title" content="Léa MARTIN, comédienne">
<meta property="og:description" content="Comédienne de 28&nbsp;ans, 1m68.">
<meta property="og:site_name" content="Cinéartistes">
<meta property="og:image" content="/media/lea-portrait.jpg">
<link rel="image_src" href="https://cdn.exemple.fr/lea-profil.jpg">
</head><body>
<img src="/img/logo-agence.png"><img src="/ui/icon-fb.png"><img src="/x/pixel.gif">
<img src="/media/lea-portrait.jpg">
<img data-src="//cdn.exemple.fr/lea-2.webp" src="data:image/gif;base64,AAAA">
<img srcset="/m/petit.jpg 300w, /m/grand.jpg 1200w, /m/moyen.jpg 600w">
<img src="javascript:alert(1)"><img src="/icones/drapeau.svg">
</body></html>`;

test('analyse de page : titre, description, site et photos probables, sans logos ni doublons', () => {
  const p = lib.analyserPage(HTML, 'https://www.exemple.fr/comedien/lea');
  assert.equal(p.titre, 'Léa MARTIN, comédienne');
  assert.equal(p.description, 'Comédienne de 28 ans, 1m68.');
  assert.equal(p.site, 'Cinéartistes');
  assert.deepEqual(p.images, [
    'https://www.exemple.fr/media/lea-portrait.jpg',
    'https://cdn.exemple.fr/lea-profil.jpg',
    'https://cdn.exemple.fr/lea-2.webp',
    'https://www.exemple.fr/m/grand.jpg',
  ]);
});

test('analyse de page : sans balises de partage, le titre de la page sert, rien ne plante', () => {
  const p = lib.analyserPage('<html><head><title>Juste un titre</title></head><body>rien</body></html>', 'https://exemple.fr/');
  assert.deepEqual(p, { titre: 'Juste un titre', description: null, site: null, images: [], entetes: [], texte: 'Juste un titre rien' });
  assert.deepEqual(lib.analyserPage('', 'https://exemple.fr/'), { titre: null, description: null, site: null, images: [], entetes: [], texte: '' });
});

const page = (extra = {}) => ({ titre: null, description: null, entetes: [], texte: '', ...extra });

test('vérification du nom : prénom et nom dans le titre, un titre de page, la description ou l\'adresse', () => {
  const u = 'https://exemple.fr/comedien/lea-martin';
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ titre: 'Léa Martin, comédienne' }), 'https://exemple.fr/'), true);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ entetes: ['MARTIN Léa'] }), 'https://exemple.fr/'), true);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ description: 'Portrait de Lea Martin' }), 'https://exemple.fr/'), true);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page(), u), true);
});

test('vérification du nom : accents, majuscules, tirets et particules ne comptent pas', () => {
  assert.equal(lib.nomSurLaPage('Jean-Michel', 'de La Fontaine', page({ titre: 'JEAN MICHEL FONTAINE — agence' }), 'https://x.fr/'), true);
  assert.equal(lib.nomSurLaPage('Zoé', 'Lefèvre', page({ titre: 'zoe lefevre' }), 'https://x.fr/'), true);
  assert.equal(lib.nomSurLaPage('Omar', 'Sy', page({ titre: 'Omar Sy — Wikipédia' }), 'https://fr.wikipedia.org/wiki/Omar_Sy'), true);
});

test('vérification du nom : une autre personne, ou seulement le prénom ou le nom, est refusée', () => {
  const u = 'https://exemple.fr/comedien/paul-durand';
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ titre: 'Paul Durand, comédien', entetes: ['Paul Durand'] }), u), false);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ titre: 'Léa Dupont' }), u), false);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ titre: 'Paul Martin' }), u), false);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page(), 'https://exemple.fr/'), false);
  // « Léa » et « Martin » éparpillés dans une longue page ne suffisent pas.
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ texte: 'Léa est une ville. Plus loin, Martin Scorsese tourne.' }), 'https://exemple.fr/'), false);
});

test('vérification du nom : à défaut, « Prénom Nom » cité dans le texte de la page', () => {
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ titre: 'Fiche', texte: 'Nos artistes : Léa Martin, 28 ans, 1m68.' }), 'https://exemple.fr/'), true);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ texte: 'MARTIN Léa — dispo' }), 'https://exemple.fr/'), true);
  assert.equal(lib.nomSurLaPage('Léa', 'MARTIN', page({ texte: 'Léa Marie Martin' }), 'https://exemple.fr/'), true);
});

test('sites Wix (agence Virtuoz) : photo géante et vignettes ramenées à une seule adresse en 1800 px', () => {
  const id = 'c704e6_4d0f6906768b4a56af8bf8c46c36b930~mv2.jpeg';
  const html = `<html><head><title>Elsa.L</title></head><body><h1>Elsa Lellouch</h1>
    <img src="https://static.wixstatic.com/media/${id}/v1/fill/w_6000,h_9000,al_c,q_90/${id}">
    <img src="https://static.wixstatic.com/media/${id}/v1/fill/w_147,h_221,al_c,q_80/${id}">
    <img src="https://static.wixstatic.com/media/c704e6_7d4a27315cd54fd09c7f80deb1976632~mv2.png/v1/fill/w_77,h_99,al_c,q_85/x.png">
    <img src="https://exemple.fr/photo.jpg"></body></html>`;
  const p = lib.analyserPage(html, 'https://www.virtuozagency.fr/acting/elsa.l');
  assert.deepEqual(p.images, [
    `https://static.wixstatic.com/media/${id}/v1/fit/w_1800,h_1800,q_90/${id}`,
    'https://static.wixstatic.com/media/c704e6_7d4a27315cd54fd09c7f80deb1976632~mv2.png/v1/fit/w_1800,h_1800,q_90/c704e6_7d4a27315cd54fd09c7f80deb1976632~mv2.png',
    'https://exemple.fr/photo.jpg',
  ]);
  assert.equal(lib.imageWixTailleUtile(new URL('https://static.wixstatic.com/shapes/abc.svg')), null);
  assert.equal(lib.imageWixTailleUtile(new URL('https://autre.fr/media/a.jpg')), null);
});
