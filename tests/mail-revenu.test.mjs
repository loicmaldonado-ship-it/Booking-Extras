// « ⚠️ Mail revenu », dernier échange et date limite sur les cartes (30/12/2026). Mails fabriqués, aucune vraie boîte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { simpleParser } from 'mailparser';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const charger = (p, mocks = {}) => {
  const js = ts.transpileModule(lire(p), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const ex = {};
  new Function('require', 'exports', 'process', js)((n) => { assert.ok(n in mocks, n); return mocks[n]; }, ex, { env: { NODE_ENV: 'production' } });
  return ex;
};
const regles = charger('src/lib/email/mail-revenu-regles.ts');
const echanges = charger('src/lib/messages/dernier-echange-regles.ts');
const echeance = charger('src/lib/casting/echeance-regles.ts');

const avis = ({ a = 'lea@exemple.fr', action = 'failed', status = '5.1.1', de = 'mailer-daemon@googlemail.com', dkim = 'pass' } = {}) =>
  [
    `Authentication-Results: mx.google.com; dkim=${dkim} header.i=@googlemail.com header.s=1; dmarc=${dkim} header.from=googlemail.com`,
    `From: Mail Delivery Subsystem <${de}>`,
    'To: casting@exemple.fr',
    'Subject: Delivery Status Notification (Failure)',
    'Message-ID: <avis1@mail.gmail.com>',
    `X-Failed-Recipients: ${a}`,
    'Content-Type: multipart/report; boundary="b"; report-type=delivery-status',
    '', '--b', 'Content-Type: text/plain', '', "Votre message n'a pas pu être remis.", '',
    '--b', 'Content-Type: message/delivery-status', '',
    'Reporting-MTA: dns; googlemail.com', '',
    `Final-Recipient: rfc822; ${a}`, `Action: ${action}`, `Status: ${status}`, 'Diagnostic-Code: smtp; 550 no such user', '',
    '--b--', '',
  ].join('\r\n');

test('avis de non-remise : reconnu à son expéditeur, pas à son sujet', () => {
  assert.equal(regles.estAvisDeRetour('Mailer-Daemon@googlemail.com'), true);
  assert.equal(regles.estAvisDeRetour('postmaster@outlook.com'), true);
  assert.equal(regles.estAvisDeRetour('lea.postmaster@exemple.fr'), false);
});

test('adresses revenues : la raison vient du code, un simple retard ne compte pas', () => {
  assert.deepEqual(regles.adressesRevenues(avis()), [{ email: 'lea@exemple.fr', raison: 'introuvable' }]);
  assert.deepEqual(regles.adressesRevenues(avis({ status: '5.2.2' }))[0].raison, 'pleine');
  assert.deepEqual(regles.adressesRevenues(avis({ status: '5.7.1' }))[0].raison, 'refuse');
  assert.deepEqual(regles.adressesRevenues(avis({ a: 'Lea@Exemple.FR' }))[0].email, 'lea@exemple.fr');
  assert.deepEqual(regles.adressesRevenues(avis({ action: 'delayed', status: '4.4.1' })), []);
  // Sans partie normalisée : l'en-tête de Gmail.
  assert.deepEqual(regles.adressesRevenues('From: x\nX-Failed-Recipients: a@b.fr,\n c@d.fr\n\nTexte'), [
    { email: 'a@b.fr', raison: 'refuse' }, { email: 'c@d.fr', raison: 'refuse' },
  ]);
  assert.equal(regles.phraseMailRevenu({ le: '2026-12-30T10:00:00Z', raison: 'introuvable' }), 'Mail revenu le 30/12 : adresse introuvable');
});

// Relève complète sur une fausse boîte : ce qui est écrit en base.
async function relever(source, { connus = [] } = {}) {
  const ecrit = [];
  const parse = await simpleParser(source);
  const db = {
    from(table) {
      const filtres = {};
      const q = new Proxy({}, {
        get(_, nom) {
          if (nom === 'then') {
            const data = table === 'projets' ? [{ id: 'p1' }] : table === 'figurant_messages' && !filtres.ilike ? connus.map((c) => ({ figurant_id: c.id, projet_id: 'p1', created_at: 'x', figurants: { email: c.email } })) : [];
            return (ok) => ok({ data, error: null });
          }
          if (nom === 'maybeSingle') return async () => ({ data: null });
          if (nom === 'ilike') return (c, v) => { filtres.ilike = [c, v]; return q; };
          if (['upsert', 'insert', 'delete'].includes(nom)) return (v) => { ecrit.push([table, nom, v]); return q; };
          return () => q;
        },
      });
      return q;
    },
  };
  const releve = charger('src/lib/email/releve.ts', {
    'server-only': {},
    '@/lib/communications-test': { communicationsDesactivees: () => false },
    imapflow: {
      ImapFlow: class {
        async connect() {}
        async logout() {}
        async mailboxOpen() { return { uidValidity: 1, uidNext: 11 }; }
        async search() { return [10]; }
        async fetchOne(_, quoi) {
          return quoi.source
            ? { source: Buffer.from(source) }
            : { envelope: { from: [{ address: parse.from.value[0].address }], messageId: parse.messageId, date: new Date('2026-12-30T10:00:00Z'), subject: parse.subject } };
        }
      },
    },
    mailparser: { simpleParser },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/projets/email': { getProjetEmailCredentials: async () => ({ credentials: { user: 'casting@exemple.fr', pass: 'x' } }) },
    '@/lib/email/authentification': charger('src/lib/email/authentification.ts'),
    '@/lib/email/reponse': charger('src/lib/email/reponse.ts'),
    '@/lib/email/mail-revenu-regles': regles,
  });
  const [res] = await releve.releverReponsesMail();
  assert.equal(res.erreur, undefined);
  return { ecrit: ecrit.filter(([t]) => t !== 'boites_mail_releve'), nouvelles: res.nouvelles };
}
const lea = { id: 'f1', email: 'Lea@exemple.fr' };

test('relève : un avis authentique sur une personne connue est noté, sans créer de fausse réponse', async () => {
  const { ecrit, nouvelles } = await relever(avis(), { connus: [lea] });
  assert.equal(nouvelles, 0);
  assert.deepEqual(ecrit, [['emails_revenus', 'upsert', { email: 'lea@exemple.fr', revenu_le: '2026-12-30T10:00:00.000Z', raison: 'introuvable' }]]);
});

test('relève : adresse inconnue du site (mail personnel) ou avis falsifié : rien n’est gardé', async () => {
  assert.deepEqual((await relever(avis({ a: 'ami@perso.fr' }), { connus: [lea] })).ecrit, []);
  assert.deepEqual((await relever(avis({ dkim: 'fail' }), { connus: [lea] })).ecrit, []);
});

test('relève : une vraie réponse arrive toujours, et retire l’alerte de son adresse', async () => {
  const mail = [
    'Authentication-Results: mx.google.com; dkim=pass header.i=@exemple.fr; dmarc=pass header.from=exemple.fr',
    'From: Lea <lea@exemple.fr>', 'Subject: Re: Convocation', 'Message-ID: <r1@exemple.fr>', 'Content-Type: text/plain; charset=utf-8', '', 'Bien reçu, merci !', '',
  ].join('\r\n');
  const { ecrit, nouvelles } = await relever(mail, { connus: [lea] });
  assert.equal(nouvelles, 1);
  assert.deepEqual(ecrit.map(([t, q]) => `${t}/${q}`), ['emails_revenus/delete', 'figurant_messages/insert']);
  assert.equal(ecrit[1][2].corps, 'Bien reçu, merci !');
});

test('dernier échange : qui, quoi, quand', () => {
  const maintenant = '2026-12-30T17:00:00Z';
  const e = (x) => echanges.phraseEchange({ sens: 'envoi', canal: 'message', categorie: 'libre', par: 'Éléa', le: '2026-12-28T10:00:00Z', ...x }, maintenant);
  assert.equal(e(), 'Éléa lui a écrit il y a 2 jours');
  assert.equal(e({ categorie: 'convocation', le: '2026-12-29T16:00:00Z' }), 'Éléa lui a envoyé la convocation hier');
  assert.equal(e({ canal: 'texto', categorie: null, le: '2026-12-30T14:00:00Z' }), 'Éléa lui a envoyé un texto il y a 3 h');
  assert.equal(e({ sens: 'reponse', par: null, le: '2026-12-30T16:55:00Z' }), 'A répondu il y a 5 min');
  assert.equal(e({ par: null, categorie: 'convocation' }), 'Convocation envoyée il y a 2 jours');
  assert.equal(e({ le: '2026-10-01T10:00:00Z' }), 'Éléa lui a écrit le 01/10/26');
  // Écrit à 23 h, lu à 1 h : deux heures, pas « hier ».
  assert.equal(echanges.ilYA('2026-12-29T22:00:00Z', '2026-12-30T00:00:00Z'), 'il y a 2 h');
});

test('date limite sur la carte de rôle', () => {
  const manque = { recue: false, attendue: true };
  const recue = { recue: true, attendue: false };
  const t = (date, profils, jour = '2027-01-10') => echeance.echeanceDuRole(date, profils, jour);
  assert.deepEqual(t('2027-01-14', [manque, manque, recue]), { texte: 'Selftapes avant le 14/01 : il en manque 2', urgent: false });
  assert.deepEqual(t('2027-01-10', [manque]), { texte: "Selftapes, dernier jour aujourd'hui : il en manque 1", urgent: true });
  assert.equal(t('2027-01-11', [manque]).texte, 'Selftapes, dernier jour demain : il en manque 1');
  assert.equal(t('2027-01-14', [recue]).texte, 'Selftapes avant le 14/01 : toutes reçues');
  assert.equal(t('2027-01-08', [manque, { ...manque, datePerso: '2027-01-12' }]).texte, 'Selftapes closes depuis le 08/01 : il en manque 2, dont 1 avec le lien rouvert');
  assert.equal(t(null, [manque]), null);
  assert.equal(t('2027-01-14', []), null);
});
