#!/usr/bin/env bash
# Tests d'intégration réels (30/10/2026) : base Supabase LOCALE + application lancée sur http://localhost:3000
# (npm run build && npm start) avec un .env.local local et BOOKING_TEST_MODE=1. Aucune donnée réelle ; chaque test
# crée ses données fictives et les supprime. Usage : bash scripts/integration-tests.sh
# GROUPE (facultatif) ne lance qu'une partie des tests, pour les répartir sur plusieurs jobs en parallèle dans la CI
# (la passe complète seule dure ~8 min) : autres-1, autres-2, passe-1 … passe-4. Sans GROUPE : tout, comme avant.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${SUPABASE_DB_CONTAINER:-supabase_db_BOOKING_EXTRAS}"
grep -q '^BOOKING_TEST_MODE=1' .env.local || { echo "BOOKING_TEST_MODE=1 requis dans .env.local"; exit 1; }
grep -Eq '^NEXT_PUBLIC_SUPABASE_URL=http://(127\.0\.0\.1|localhost)' .env.local || { echo "Base locale uniquement"; exit 1; }
fail=0
GROUPE="${GROUPE:-}"
# Vrai si aucun groupe n'est demandé, ou si c'est celui-ci.
dans() { [[ -z "$GROUPE" || "$GROUPE" == "$1" ]]; }
node scripts/seed-medias-local.mjs
if dans autres-1; then
echo "== Suites SQL (transaction annulée) =="
for f in tests/*-local.sql; do
  # rgpd-snapshot dépend d'identifiants de la base de recette d'Éléa, absents du seed.
  [[ "$f" == *rgpd-snapshot-local.sql ]] && continue
  if out=$(docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q < "$f" 2>&1) && ! grep -q ERROR <<<"$out"; then echo "OK  $f"; else echo "KO  $f"; grep -m1 ERROR <<<"$out" || true; fail=1; fi
done
echo "== Tests navigateur / API sur l'application =="
docker exec -i "$DB" psql -U postgres -d postgres -qc "delete from candidate_auth_attempts; delete from limites_publiques" >/dev/null
fi
if dans autres-1; then
for t in qa06-mobile-a11y storage-isolation-local auth-e2e-local bug11-upload-validation can03-doublons-local bug08-share-token-access sec05-share-links sec04-read-leak-pages bug02-all-actions-cross-team; do
  if node "tests/$t.mjs" > "/tmp/integration-$t.log" 2>&1; then echo "OK  $t"; else echo "KO  $t"; tail -60 "/tmp/integration-$t.log"; fail=1; fi
  docker exec -i "$DB" psql -U postgres -d postgres -qc "delete from candidate_auth_attempts; delete from limites_publiques" >/dev/null
done
fi
if dans autres-2; then
for t in med01-compression-images med02-envoi-video bug13-erreurs-mutations leg-mineurs-rgpd-e2e annonces-can05-met02 routes-export-acces textos-rattachement securite-entetes csp-navigateur sec06-audit-2026-10-31 sec07-base-profils-section sec08-limite-inscriptions sec09-passe-boite-noire mineurs-entree-menu invitation-cheffe-e2e pieces-jointes signup-sans-profil; do
  if node "tests/$t.mjs" > "/tmp/integration-$t.log" 2>&1; then echo "OK  $t"; else echo "KO  $t"; tail -60 "/tmp/integration-$t.log"; fail=1; fi
  # Compteurs anti-abus remis à zéro entre deux tests indépendants (tous partagent la connexion locale).
  docker exec -i "$DB" psql -U postgres -d postgres -qc "delete from candidate_auth_attempts; delete from limites_publiques" >/dev/null
done
fi
# Passe complète (toutes les pages × 4 rôles × 4 largeurs) : une largeur par groupe en CI, les quatre sans GROUPE.
passe() {
  if WIDTHS="$1" node tests/passe-complete.mjs > "/tmp/integration-passe-complete-$2.log" 2>&1; then echo "OK  passe-complete ($1 px)"; else echo "KO  passe-complete ($1 px)"; grep '^KO ' "/tmp/integration-passe-complete-$2.log" | head -40 || true; tail -5 "/tmp/integration-passe-complete-$2.log"; fail=1; fi
  docker exec -i "$DB" psql -U postgres -d postgres -qc "delete from candidate_auth_attempts; delete from limites_publiques" >/dev/null
}
if [[ -z "$GROUPE" ]]; then passe "320,375,768,1280" toutes; fi
if dans passe-1; then passe 320 320; fi
if dans passe-2; then passe 375 375; fi
if dans passe-3; then passe 768 768; fi
if dans passe-4; then passe 1280 1280; fi
# QA-08 : lit le journal de `npm start` (NEXT_LOG, défaut /tmp/next.log comme dans la CI).
if [ -f "${NEXT_LOG:-/tmp/next.log}" ]; then
  if node tests/qa08-journal-erreurs.mjs > /tmp/integration-qa08.log 2>&1; then echo "OK  qa08-journal-erreurs"; else echo "KO  qa08-journal-erreurs"; tail -5 /tmp/integration-qa08.log; fail=1; fi
else echo "KO  qa08-journal-erreurs : journal de l'appli introuvable (NEXT_LOG)"; fail=1; fi
if dans autres-2; then
# Recette technique (MET/COM/CAN) : nécessite la capture des emails par Mailpit (BOOKING_TEST_SMTP_URL dans .env.local).
if grep -q '^BOOKING_TEST_SMTP_URL=smtp' .env.local 2>/dev/null; then
  if node tests/recette-technique-e2e.mjs > /tmp/integration-recette.log 2>&1; then echo "OK  recette-technique-e2e"; else echo "KO  recette-technique-e2e"; tail -5 /tmp/integration-recette.log; fail=1; fi
  docker exec -i "$DB" psql -U postgres -d postgres -qc "delete from candidate_auth_attempts; delete from limites_publiques" >/dev/null
else echo "KO  recette-technique-e2e : BOOKING_TEST_SMTP_URL absent de .env.local (voir .env.example)"; fail=1; fi
fi
if dans autres-1; then
for t in sec04-read-leak-pages bug02-all-actions-cross-team; do
  if ACTOR=assistante-hors-projet node "tests/$t.mjs" > "/tmp/integration-$t-assistante.log" 2>&1; then echo "OK  $t (assistante hors projet)"; else echo "KO  $t (assistante hors projet)"; tail -5 "/tmp/integration-$t-assistante.log"; fail=1; fi
done
fi
exit $fail
