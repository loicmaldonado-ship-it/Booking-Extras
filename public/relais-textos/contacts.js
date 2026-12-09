// Booking Extras — range des contacts dans l'app Contacts du Mac (lancé par le relais : osascript -l JavaScript).
// Usage : contacts.js <entrée.json> <sortie.json> [test]   ·   contacts.js verifier (demande l'autorisation)
// Entrée : {"contacts":[{id, prenom, nom, telephone, email, groupe, note}]}
// Sortie : {"resultats":[{id, resultat:"cree"|"mis_a_jour"}|{id, erreur}]} ou {"erreur": "..."}
// Une personne déjà dans Contacts (même numéro, sinon même email) est mise à jour, jamais recréée : son nom n'est pas
// changé (sauf fiche sans nom), le téléphone / l'email manquants sont ajoutés, la note du projet est ajoutée une fois.
// Chaque contact est rangé dans le groupe du projet, créé au besoin. Avec iCloud, tout arrive sur l'iPhone.
ObjC.import('Foundation');

function lire(chemin) {
  return $.NSString.stringWithContentsOfFileEncodingError(chemin, $.NSUTF8StringEncoding, null).js;
}
function ecrire(chemin, objet) {
  $(JSON.stringify(objet)).writeToFileAtomicallyEncodingError(chemin, true, $.NSUTF8StringEncoding, null);
}
// Les 9 derniers chiffres : « 06 12 34 56 78 », « +33 6 12 34 56 78 » et « 0033612345678 » sont le même numéro.
function cleTel(v) {
  var c = String(v || '').replace(/\D/g, '');
  return c.length >= 9 ? c.slice(-9) : '';
}
function cleEmail(v) {
  return String(v || '').trim().toLowerCase();
}
function messageErreur(e) {
  var m = String((e && e.message) || e);
  if (/-1743|not authori[sz]ed|pas autoris/i.test(m)) {
    return "Accès à Contacts refusé : Réglages Système → Confidentialité et sécurité → Automatisation → bash → coche Contacts.";
  }
  return m.slice(0, 250);
}

function run(argv) {
  var C = Application('Contacts');
  if (argv[0] === 'verifier') {
    C.people.length;
    return 'ok';
  }
  var entree = JSON.parse(lire(argv[0]));
  var sortie = argv[1];
  var test = argv[2] === 'test';
  var contacts = entree.contacts || [];
  var resultats = [];

  if (test) {
    contacts.forEach(function (c) { resultats.push({ id: c.id, resultat: 'cree' }); });
    ecrire(sortie, { resultats: resultats });
    return 'TEST : ' + contacts.length + ' contact(s) non rangés';
  }

  // Index du carnet, lu en une fois (beaucoup plus rapide que personne par personne).
  var parTel = {}, parEmail = {};
  try {
    var ids = C.people.id();
    var tels = C.people.phones.value();
    var emails = C.people.emails.value();
    for (var i = 0; i < ids.length; i++) {
      (tels[i] || []).forEach(function (t) { var k = cleTel(t); if (k && !parTel[k]) parTel[k] = ids[i]; });
      (emails[i] || []).forEach(function (e) { var k = cleEmail(e); if (k && !parEmail[k]) parEmail[k] = ids[i]; });
    }
  } catch (e) {
    ecrire(sortie, { erreur: messageErreur(e) });
    return 'erreur : ' + messageErreur(e);
  }

  var groupes = {};
  function groupe(nom) {
    if (groupes[nom]) return groupes[nom];
    var trouves = C.groups.whose({ name: nom })();
    var g = trouves.length > 0 ? trouves[0] : null;
    if (!g) {
      g = C.Group({ name: nom });
      C.groups.push(g);
    }
    groupes[nom] = { objet: g, membres: {} };
    try { g.people.id().forEach(function (id) { groupes[nom].membres[id] = true; }); } catch (e) {}
    return groupes[nom];
  }

  var aRanger = [];
  var crees = 0, maj = 0, erreurs = 0;
  contacts.forEach(function (c) {
    try {
      var kt = cleTel(c.telephone), ke = cleEmail(c.email);
      var id = (kt && parTel[kt]) || (ke && parEmail[ke]) || null;
      var p;
      if (id) {
        p = C.people.byId(id);
        if (!p.firstName() && !p.lastName()) {
          p.firstName = c.prenom || '';
          p.lastName = c.nom || '';
        }
        if (c.telephone && kt && !p.phones.value().some(function (t) { return cleTel(t) === kt; })) {
          p.phones.push(C.Phone({ label: 'mobile', value: c.telephone }));
        }
        if (ke && !p.emails.value().some(function (e) { return cleEmail(e) === ke; })) {
          p.emails.push(C.Email({ label: 'home', value: c.email }));
        }
        var ligne = c.note ? c.groupe.replace(/^Booking Extras · /, '') + ' : ' + c.note : '';
        var note = p.note() || '';
        if (ligne && note.indexOf(ligne) === -1) p.note = note ? note + '\n' + ligne : ligne;
        maj++;
        resultats.push({ id: c.id, resultat: 'mis_a_jour' });
      } else {
        p = C.Person({ firstName: c.prenom || '', lastName: c.nom || '', note: c.note ? c.groupe.replace(/^Booking Extras · /, '') + ' : ' + c.note : '' });
        C.people.push(p);
        if (c.telephone) p.phones.push(C.Phone({ label: 'mobile', value: c.telephone }));
        if (c.email) p.emails.push(C.Email({ label: 'home', value: c.email }));
        id = p.id();
        if (kt) parTel[kt] = id;
        if (ke) parEmail[ke] = id;
        crees++;
        resultats.push({ id: c.id, resultat: 'cree' });
      }
      aRanger.push({ id: id, groupe: c.groupe, contact: c.id });
    } catch (e) {
      erreurs++;
      resultats.push({ id: c.id, erreur: messageErreur(e) });
    }
  });

  try {
    C.save();
    aRanger.forEach(function (r) {
      try {
        var g = groupe(r.groupe);
        if (!g.membres[r.id]) {
          C.add(C.people.byId(r.id), { to: g.objet });
          g.membres[r.id] = true;
        }
      } catch (e) {}
    });
    C.save();
  } catch (e) {
    ecrire(sortie, { erreur: messageErreur(e) });
    return 'erreur : ' + messageErreur(e);
  }

  ecrire(sortie, { resultats: resultats });
  return crees + ' créé(s), ' + maj + ' mis à jour, ' + erreurs + ' erreur(s)';
}
