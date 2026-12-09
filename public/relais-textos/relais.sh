#!/bin/bash
# Booking Extras — relais textos du Mac.
# Récupère les textos mis en file sur le site (clé personnelle) et les
# envoie un par un avec l'app Messages, depuis ton numéro, en espaçant les
# envois pour ne pas être pris pour du spam. Remonte aussi au site les
# réponses reçues dans Messages, uniquement de la part des numéros à qui le
# site a écrit (il faut autoriser l'« Accès complet au disque »). Avec cet
# accès, chaque texto part en SMS par l'iPhone (Transfert de SMS) et il est
# vérifié ; s'il finit « Non distribué » il est signalé « à vérifier », sans
# renvoi automatique. iMessage n'est plus utilisé (voir IMESSAGE plus bas).
DOSSIER="${BOOKING_RELAIS_DOSSIER:-$HOME/Library/Application Support/BookingExtrasRelais}"
source "$DOSSIER/config"   # SITE, CLE, MODE, DELAI_MIN, DELAI_MAX, TEST
TMP="$DOSSIER/reponse.json"
journal() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
CHATDB="${BOOKING_CHAT_DB:-$HOME/Library/Messages/chat.db}"
ETAT_SMS="$DOSSIER/dernier_sms"
derniere_releve=0
acces_signale=""
# Pause automatique : après SEUIL_PAUSE envois de suite en échec (Messages ne répond plus : iMessage refusé, Transfert de
# SMS de l'iPhone en panne…), le relais arrête de puiser dans la file, le signale au site, et réessaie avec UN texto
# toutes les PAUSE_SECONDES. Les textos qui attendent restent intacts au lieu de partir en erreur un par un.
SEUIL_PAUSE="${BOOKING_SEUIL_PAUSE:-3}"
PAUSE_SECONDES="${BOOKING_PAUSE_SECONDES:-900}"
echecs_suite=0
pause_signalee=""

# Remise à zéro après un envoi en masse : une grosse vague dégrade la liaison Messages ↔ iPhone (iMessage refusé, SMS
# « Non distribué » même à la main). Quand la file se vide après au moins SEUIL_MASSE textos, le relais ferme Messages,
# redémarre le service iMessage du Mac (imagent, relancé tout seul par macOS) et rouvre Messages : la vague suivante part
# d'un état propre. Réglages à changer dans le fichier « config » du relais (une ligne chacun), sans toucher au script :
#   SEUIL_MASSE=8        textos envoyés depuis la dernière remise ; 0 = jamais de remise à zéro
#   REMISE_IMAGENT=1     0 = fermer / rouvrir Messages seulement, sans redémarrer le service iMessage
#   REMISE_ATTENTE=5     secondes d'attente entre chaque étape
SEUIL_MASSE="${SEUIL_MASSE:-${BOOKING_SEUIL_MASSE:-8}}"
REMISE_IMAGENT="${REMISE_IMAGENT:-${BOOKING_REMISE_IMAGENT:-1}}"
REMISE_ATTENTE="${REMISE_ATTENTE:-${BOOKING_REMISE_ATTENTE:-5}}"
envois_depuis_remise=0

remise_a_zero() {
  local raison="$1"
  [ -n "$BOOKING_SANS_REMISE" ] && return 0
  journal "Remise à zéro de Messages ($raison)"
  osascript -e 'tell application "Messages" to quit' > /dev/null 2>&1 || killall Messages > /dev/null 2>&1 || true
  sleep "$REMISE_ATTENTE"
  if [ "$REMISE_IMAGENT" = "1" ]; then
    killall imagent > /dev/null 2>&1 || true
    sleep $(( REMISE_ATTENTE * 2 ))
  fi
  open -g -a Messages > /dev/null 2>&1 || true
  sleep "$REMISE_ATTENTE"
  envois_depuis_remise=0
  journal "Remise à zéro terminée : Messages est rouvert"
}

envoyer_reponses() {
  curl -fsS -m 30 -X POST -H "Authorization: Bearer $CLE" -H "Content-Type: application/json" \
    --data @"$1" "$SITE/api/relais-textos/reponses" > /dev/null
}

# Réponses reçues dans Messages → site (au plus une fois par minute).
relever_reponses() {
  [ -n "$TEST" ] && [ -z "$BOOKING_CHAT_DB" ] && return 0
  local maintenant; maintenant=$(date +%s)
  (( maintenant - derniere_releve < 60 )) && return 0
  derniere_releve=$maintenant
  [ -f "$DOSSIER/reponses.js" ] || return 0
  if ! sqlite3 "file:$CHATDB?mode=ro" "select 1" > /dev/null 2>&1; then
    if [ -z "$acces_signale" ]; then
      journal "Réponses texto : accès à Messages refusé (Réglages → Confidentialité → Accès complet au disque)"
      acces_signale=1
    fi
    echo '{"erreur":"acces"}' > "$DOSSIER/reponses.json"
    envoyer_reponses "$DOSSIER/reponses.json"
    return 0
  fi
  acces_signale=""
  curl -fsS -m 30 -X POST -H "Authorization: Bearer $CLE" "$SITE/api/relais-textos/numeros" -o "$DOSSIER/numeros.json" || return 0
  if [ ! -s "$ETAT_SMS" ]; then
    # Premier passage : on reprend les 3 derniers jours.
    sqlite3 "file:$CHATDB?mode=ro" "SELECT COALESCE(MAX(ROWID),0) FROM message WHERE date < (strftime('%s','now')-978307200-259200)*1000000000" > "$ETAT_SMS"
  fi
  local nb liste="" i tel dernier
  nb=$(plutil -extract numeros raw -o - "$DOSSIER/numeros.json" 2>/dev/null || echo 0)
  for ((i = 0; i < nb; i++)); do
    tel=$(plutil -extract "numeros.$i" raw -o - "$DOSSIER/numeros.json")
    tel="${tel//[^+0-9]/}"
    [ -n "$tel" ] && liste+="${liste:+,}'$tel'"
  done
  dernier=$(cat "$ETAT_SMS")
  if [ -z "$liste" ]; then
    echo '{"reponses":[]}' > "$DOSSIER/reponses.json"
    envoyer_reponses "$DOSSIER/reponses.json"
    return 0
  fi
  sqlite3 -json "file:$CHATDB?mode=ro" "SELECT m.ROWID AS rowid, m.guid AS guid, h.id AS tel, m.date AS date, m.text AS texte, hex(m.attributedBody) AS corps_hex FROM message m JOIN handle h ON h.ROWID = m.handle_id WHERE m.is_from_me = 0 AND m.ROWID > ${dernier:-0} AND h.id IN ($liste) ORDER BY m.ROWID LIMIT 200" > "$DOSSIER/messages.json" 2> /dev/null || return 0
  local nouveau
  nouveau=$(osascript -l JavaScript "$DOSSIER/reponses.js" "$DOSSIER/messages.json" "$DOSSIER/reponses.json" "${dernier:-0}") || return 0
  if envoyer_reponses "$DOSSIER/reponses.json"; then
    [ "$nouveau" != "${dernier:-0}" ] && journal "Réponses texto remontées au site (jusqu'au message $nouveau)"
    echo "$nouveau" > "$ETAT_SMS"
  fi
}

# Distribution d'un texto qu'on vient de confier à Messages : regarde dans
# sa base le dernier message parti vers ce numéro après « avant », toutes
# les 5 s pendant « tours » × 5 s. Affiche « ok <service> », « echec <code>
# <service> », « attente <service> » (toujours en cours), « absent » (pas
# trouvé) ou « acces » (pas d'Accès complet au disque).
etat_distribution() {
  local tel="$1" avant="$2" tours="$3" t ligne code envoye service dernier=absent
  sqlite3 "file:$CHATDB?mode=ro" "select 1" > /dev/null 2>&1 || { echo acces; return; }
  for ((t = 0; t < tours; t++)); do
    sleep 5
    ligne=$(sqlite3 "file:$CHATDB?mode=ro" "SELECT m.error || '|' || m.is_sent || '|' || m.service FROM message m JOIN handle h ON h.ROWID = m.handle_id WHERE m.is_from_me = 1 AND m.ROWID > ${avant:-0} AND h.id = '$tel' ORDER BY m.ROWID DESC LIMIT 1" 2> /dev/null)
    [ -z "$ligne" ] && continue
    IFS='|' read -r code envoye service <<< "$ligne"
    if [ "${code:-0}" != "0" ]; then echo "echec $code $service"; return; fi
    if [ "$envoye" = "1" ]; then echo "ok $service"; return; fi
    dernier="attente $service"
  done
  echo "$dernier"
}

# Tout en SMS par défaut (choix de Loïc, 06/12/2026) : un iMessage peut s'afficher « Distribué » sans que la personne
# l'ait reçu (arrivé sur un ancien iPhone ou un iPad encore lié à son numéro). Le SMS, lui, arrive sur n'importe quel
# téléphone. IMESSAGE=1 dans le fichier « config » remet l'ancien fonctionnement (iMessage d'abord).
IMESSAGE="${IMESSAGE:-${BOOKING_IMESSAGE:-0}}"

# Avec IMESSAGE=1 — un iMessage « envoyé » n'est pas forcément reçu : si le numéro est encore inscrit à iMessage alors que la personne a
# changé de téléphone ou coupé iMessage, la bulle reste bleue, sans erreur, mais jamais « Distribué ». On attend donc
# « Distribué » jusqu'à ATTENTE_DISTRIBUE × 5 s (1 min 30 par défaut) ; sinon le texto repart en SMS.
ATTENTE_DISTRIBUE="${ATTENTE_DISTRIBUE:-${BOOKING_ATTENTE_DISTRIBUE:-18}}"
imessage_distribue() {
  local tel="$1" avant="$2" tours="$3" t ligne livre code
  for ((t = 0; t < tours; t++)); do
    ligne=$(sqlite3 "file:$CHATDB?mode=ro" "SELECT m.is_delivered || '|' || m.error FROM message m JOIN handle h ON h.ROWID = m.handle_id WHERE m.is_from_me = 1 AND m.ROWID > ${avant:-0} AND h.id = '$tel' AND m.service = 'iMessage' ORDER BY m.ROWID DESC LIMIT 1" 2> /dev/null)
    IFS='|' read -r livre code <<< "$ligne"
    [ -n "$code" ] && [ "$code" != "0" ] && return 1
    [ "$livre" = "1" ] && return 0
    sleep 5
  done
  return 1
}

dernier_message() {
  sqlite3 "file:$CHATDB?mode=ro" "SELECT COALESCE(MAX(ROWID),0) FROM message" 2> /dev/null || echo 0
}

# Un essai : confie le texto à Messages avec ce mode, puis attend son état.
essai_envoi() {
  local tel="$1" texte="$2" mode="$3" tours="$4" avant sortie
  avant=$(dernier_message)
  if ! sortie=$(osascript "$DOSSIER/envoyer.applescript" "$tel" "$texte" "$mode" 2>&1); then
    echo "refus $sortie"
    return
  fi
  etat_distribution "$tel" "$avant" "$tours"
}

# iMessage ou SMS pour ce numéro, d'après l'historique de Messages (90 jours) :
# dernier iMessage refusé, ou jamais « Distribué » au bout de 10 min → « sms » ;
# iMessage distribué ou reçu → « imessage » ; message reçu en SMS / RCS → « sms » ;
# inconnu → « imessage » (essayé d'abord). Les SMS qu'on a envoyés ne comptent
# pas (l'ancien relais forçait le SMS, même pour les iPhone).
service_prefere() {
  local tel="$1" ligne service moi code envoye livre vieux
  ligne=$(sqlite3 "file:$CHATDB?mode=ro" "SELECT m.service || '|' || m.is_from_me || '|' || m.error || '|' || m.is_sent || '|' || m.is_delivered || '|' || (m.date < (strftime('%s','now') - 978307200 - 600) * 1000000000) FROM message m JOIN handle h ON h.ROWID = m.handle_id WHERE h.id = '$tel' AND m.date > (strftime('%s','now') - 978307200 - 90*86400) * 1000000000 AND (m.service = 'iMessage' OR m.is_from_me = 0) ORDER BY m.ROWID DESC LIMIT 1" 2> /dev/null)
  [ -z "$ligne" ] && { echo imessage; return; }
  IFS='|' read -r service moi code envoye livre vieux <<< "$ligne"
  if [ "$service" = "iMessage" ]; then
    if [ "$moi" = "1" ] && [ "${code:-0}" != "0" ]; then echo sms
    elif [ "$moi" = "1" ] && [ "$livre" != "1" ] && [ "$vieux" = "1" ]; then echo sms
    else echo imessage; fi
  else
    echo sms
  fi
}

# iMessage d'abord (part directement du Mac, instantané pour les iPhone),
# sauf numéro connu sans iMessage ; s'il échoue, SMS par l'iPhone, un seul essai :
# « Non distribué » est signalé « à vérifier », jamais renvoyé tout seul. Sans Accès
# complet au disque : un seul envoi dans le mode réglé, sans vérification (ancien fonctionnement).
envoyer_avec_verification() {
  local tel="$1" texte="$2" etat
  if ! sqlite3 "file:$CHATDB?mode=ro" "select 1" > /dev/null 2>&1 || [ "$MODE" = "sms-seul" ]; then
    if sortie=$(osascript "$DOSSIER/envoyer.applescript" "$tel" "$texte" "${MODE/-seul/}" 2>&1); then
      journal "Envoyé à $tel (distribution non vérifiée : pas d'accès à Messages)"
      return 0
    fi
    erreur="$sortie"
    return 1
  fi
  if [ "$IMESSAGE" = "1" ] && [ "$(service_prefere "$tel")" = "imessage" ]; then
    local avant_imessage
    avant_imessage=$(dernier_message)
    etat=$(essai_envoi "$tel" "$texte" imessage-seul 6)
    case "$etat" in
      ok*)
        if imessage_distribue "$tel" "$avant_imessage" "$ATTENTE_DISTRIBUE"; then
          journal "Envoyé à $tel ($etat, distribué)"; return 0
        fi
        journal "iMessage parti mais jamais « Distribué » pour $tel (téléphone changé ou iMessage coupé ?), passage en SMS" ;;
      *) journal "iMessage impossible pour $tel ($etat), passage en SMS" ;;
    esac
  fi
  # Un seul essai SMS. « Non distribué » vient du Mac, qui attend la réponse de l'iPhone (Transfert de SMS) :
  # si l'iPhone répond trop tard, le Mac affiche un échec alors que le SMS est parti. Renvoyer enverrait
  # alors le texto en double : on le signale « à vérifier » et on passe au suivant.
  etat=$(essai_envoi "$tel" "$texte" sms-seul 36)
  case "$etat" in
    ok*) journal "Envoyé à $tel ($etat)"; return 0 ;;
    attente*)
      # Toujours en cours au bout de 3 min : pas de nouvel essai (risque de doublon), mais signalé sur le site.
      erreur="SMS bloqué en cours d'envoi au bout de 3 min ($etat) : vérifie le Transfert de SMS de l'iPhone"
      return 1 ;;
  esac
  erreur="À vérifier : Messages indique « Non distribué » ($etat), mais le SMS est peut-être bien parti. Regarde la conversation sur ton iPhone avant de renvoyer."
  journal "SMS pour $tel : $erreur"
  return 1
}

# Contacts du Mac : « 📇 Ajouter à mes contacts » sur le site met des fiches en file ; le relais les range dans l'app
# Contacts (création ou mise à jour, groupe par projet), au plus une fois toutes les 30 s. Synchronisé sur l'iPhone par
# iCloud. La première fois, macOS demande d'autoriser bash à contrôler Contacts.
derniere_contacts=0
ranger_contacts() {
  [ -f "$DOSSIER/contacts.js" ] || return 0
  local maintenant n sortie
  maintenant=$(date +%s)
  (( maintenant - derniere_contacts < 30 )) && return 0
  derniere_contacts=$maintenant
  curl -fsS -m 30 -X POST -H "Authorization: Bearer $CLE" "$SITE/api/relais-textos/contacts" -o "$DOSSIER/contacts.json" || return 0
  n=$(plutil -extract contacts raw -o - "$DOSSIER/contacts.json" 2>/dev/null || echo 0)
  [ "$n" = "0" ] && return 0
  rm -f "$DOSSIER/contacts-resultat.json"
  if ! sortie=$(osascript -l JavaScript "$DOSSIER/contacts.js" "$DOSSIER/contacts.json" "$DOSSIER/contacts-resultat.json" "${TEST:+test}" 2>&1); then
    journal "Contacts : échec ($sortie)"
    osascript -l JavaScript -e 'function run(a){return JSON.stringify({erreur:"Contacts ne répond pas : "+a[0].slice(0,200)})}' "$sortie" > "$DOSSIER/contacts-resultat.json"
  else
    journal "Contacts : $n reçu(s) — $sortie"
  fi
  [ -s "$DOSSIER/contacts-resultat.json" ] || return 0
  curl -fsS -m 30 -X POST -H "Authorization: Bearer $CLE" -H "Content-Type: application/json" \
    --data @"$DOSSIER/contacts-resultat.json" "$SITE/api/relais-textos/contacts-resultat" > /dev/null || true
}

json_resultat() {
  osascript -l JavaScript -e 'function run(a){return JSON.stringify({id:a[0],ok:a[1]==="1",erreur:a[2]})}' "$1" "$2" "$3"
}

# Dit au site si le relais est en pause (1) ou reprend (0), pour l'affichage dans Équipe → Textos.
signaler_etat() {
  local corps
  corps=$(osascript -l JavaScript -e 'function run(a){return JSON.stringify({pause:a[0]==="1",raison:a[1]})}' "$1" "$2") || return 0
  curl -fsS -m 30 -X POST -H "Authorization: Bearer $CLE" -H "Content-Type: application/json" \
    --data "$corps" "$SITE/api/relais-textos/etat" > /dev/null 2>&1 || true
}

mettre_en_pause() {
  local raison="Messages ne répond plus : $echecs_suite envois de suite en échec (dernier : ${1:0:200})"
  journal "Pause automatique : $raison ; nouvel essai dans $((PAUSE_SECONDES / 60)) min"
  signaler_etat 1 "$raison"
  pause_signalee=1
  local fin=$(( $(date +%s) + PAUSE_SECONDES ))
  local pas=30
  (( PAUSE_SECONDES < pas )) && pas=$PAUSE_SECONDES
  while (( $(date +%s) < fin )); do
    relever_reponses
    ranger_contacts
    sleep "$pas"
  done
  remise_a_zero "fin de la pause"
  journal "Fin de la pause : nouvel essai avec le texto suivant"
  # Un seul échec suffit à repartir en pause tant que Messages ne répond pas.
  echecs_suite=$(( SEUIL_PAUSE - 1 ))
}

journal "Relais démarré (site : $SITE, mode : $MODE${TEST:+, TEST sans envoi})"
signaler_etat 0 ""
while true; do
  if ! curl -fsS -m 30 -X POST -H "Authorization: Bearer $CLE" "$SITE/api/relais-textos/suivants" -o "$TMP"; then
    journal "Site injoignable ou clé refusée, nouvel essai dans 60 s"
    sleep 60
    continue
  fi
  n=$(plutil -extract textos raw -o - "$TMP" 2>/dev/null || echo 0)
  relever_reponses
  ranger_contacts
  if [ "$n" = "0" ]; then
    if (( SEUIL_MASSE > 0 && envois_depuis_remise >= SEUIL_MASSE )); then
      remise_a_zero "fin d'un envoi en masse : $envois_depuis_remise textos"
    fi
    sleep 20
    continue
  fi
  for ((i = 0; i < n; i++)); do
    id=$(plutil -extract "textos.$i.id" raw -o - "$TMP")
    tel=$(plutil -extract "textos.$i.telephone" raw -o - "$TMP")
    texte=$(plutil -extract "textos.$i.message" raw -o - "$TMP")
    if [ -n "$TEST" ]; then
      journal "TEST — pas envoyé à $tel : ${texte:0:60}…"
      ok=1; erreur=""
    else
      tel="${tel//[^+0-9]/}"
      erreur=""
      envois_depuis_remise=$(( envois_depuis_remise + 1 ))
      if envoyer_avec_verification "$tel" "$texte"; then
        ok=1; erreur=""
      else
        journal "Échec pour $tel : $erreur"
        ok=0
      fi
    fi
    curl -fsS -m 30 -X POST -H "Authorization: Bearer $CLE" -H "Content-Type: application/json" \
      --data "$(json_resultat "$id" "$ok" "$erreur")" "$SITE/api/relais-textos/resultat" > /dev/null
    if [ "$ok" = "1" ]; then
      echecs_suite=0
      if [ -n "$pause_signalee" ]; then
        journal "Messages répond de nouveau : reprise"
        signaler_etat 0 ""
        pause_signalee=""
      fi
    else
      echecs_suite=$(( echecs_suite + 1 ))
      if (( echecs_suite >= SEUIL_PAUSE )); then
        mettre_en_pause "$erreur"
        break
      fi
    fi
    sleep $(( RANDOM % (DELAI_MAX - DELAI_MIN + 1) + DELAI_MIN ))
  done
done
