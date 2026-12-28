#!/usr/bin/env bash
# Uploadt het pakket uit dist/deploy/ naar Hostinger, uitsluitend naar de submap `games/`.
#
# Vereist drie omgevingsvariabelen uit de Hostinger-operatie `hosting_files_generate-upload-url`
# (het zijn tijdelijke sleutels; zet ze nooit in git):
#   DG_UPLOAD_URL   de upload-URL
#   DG_AUTH         auth_key
#   DG_AUTH_REST    rest_auth_key
#
# Gebruik:  scripts/upload-tus.sh [pakketmap]      (standaard dist/deploy)
#
# Raakt nooit iets buiten `games/` aan en uploadt nooit config.php (die staat niet in het pakket).
# Volgorde: eerst alle .htaccess-bestanden, zodat gevoelige bestanden nooit even onbeschermd staan;
# het spelregister en index.html als laatste, zodat de app pas "aan" gaat als alles er staat.

set -euo pipefail

# Lokale instellingen (token voor de migraties); staat in .gitignore.
ENV_FILE="$(dirname "$0")/../.env.deploy"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi

: "${DG_UPLOAD_URL:?DG_UPLOAD_URL ontbreekt}"
: "${DG_AUTH:?DG_AUTH ontbreekt}"
: "${DG_AUTH_REST:?DG_AUTH_REST ontbreekt}"

SRC="${1:-dist/deploy}"
REMOTE_DIR="games"

[ -f "$SRC/index.html" ] || { echo "Geen pakket in $SRC (draai npm run deploy:package)." >&2; exit 1; }
if find "$SRC" -name config.php | grep -q .; then
  echo "config.php zit in het pakket; stop." >&2
  exit 1
fi

send() {
  local target="$1" file="$2" size="$3"
  curl -sS -o /dev/null -f --max-time 120 -X POST "$target" \
    -H "X-Auth: $DG_AUTH" -H "X-Auth-Rest: $DG_AUTH_REST" \
    -H "Tus-Resumable: 1.0.0" -H "Upload-Length: $size" -H "Upload-Offset: 0" &&
    curl -sS -o /dev/null -f --max-time 120 -X PATCH "$target" \
      -H "X-Auth: $DG_AUTH" -H "X-Auth-Rest: $DG_AUTH_REST" \
      -H "Tus-Resumable: 1.0.0" -H "Content-Type: application/offset+octet-stream" \
      -H "Upload-Offset: 0" --data-binary "@$file"
}

# Een weggevallen verbinding mag de deploy niet halverwege laten stranden: elk bestand krijgt vier kansen.
upload() {
  local rel="$1" file="$SRC/$1" size try
  size=$(wc -c < "$file" | tr -d ' ')
  for try in 1 2 3 4; do
    if send "$DG_UPLOAD_URL/$REMOTE_DIR/$rel?override=true" "$file" "$size"; then
      echo "  $REMOTE_DIR/$rel ($size bytes)"
      return 0
    fi
    echo "  $rel: poging $try mislukt" >&2
    sleep $((try * 2))
  done
  echo "Uploaden van $rel is niet gelukt; stop." >&2
  exit 1
}

mapfile -t ALL < <(cd "$SRC" && find . -type f | sed 's|^\./||' | sort)

echo "1/3 .htaccess-bestanden"
for f in "${ALL[@]}"; do [[ "$f" == *.htaccess ]] && upload "$f"; done
echo "2/3 overige bestanden"
for f in "${ALL[@]}"; do [[ "$f" == *.htaccess || "$f" == "index.html" || "$f" == *GameRegistry.php ]] || upload "$f"; done
echo "3/3 spelregister en index.html"
# Het register verwijst naar alle spellen; die staan er nu allemaal.
for f in "${ALL[@]}"; do [[ "$f" != *GameRegistry.php ]] || upload "$f"; done
upload "index.html"
echo "Klaar: ${#ALL[@]} bestanden naar $REMOTE_DIR/."

# Database-migraties: draai alles wat nog niet is uitgevoerd (het endpoint doet niets als alles al is gedraaid).
if [ -n "${DG_MIGRATE_TOKEN:-}" ] && [ -n "${DG_SITE_URL:-}" ]; then
  echo "Migraties uitvoeren..."
  BODY=$(mktemp)
  CODE=$(curl -sS -o "$BODY" -w "%{http_code}" -X POST -H "X-Migrate-Token: $DG_MIGRATE_TOKEN" "$DG_SITE_URL/api/migrate" || true)
  cat "$BODY"; echo " [HTTP $CODE]"
  rm -f "$BODY"
  [ "$CODE" = "200" ] || { echo "Migratie niet gelukt (zie hierboven)." >&2; exit 1; }
else
  echo "Migraties overgeslagen: DG_MIGRATE_TOKEN en DG_SITE_URL ontbreken (zie .env.deploy.example)." >&2
fi
