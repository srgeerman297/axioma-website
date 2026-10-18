#!/usr/bin/env bash
# Usage: scripts/deploy.sh preview   -> preview alias (does NOT touch axioma-corp.com)
#        scripts/deploy.sh production -> live site (requires explicit approval)
set -euo pipefail
cd "$(dirname "$0")/.."
WRANGLER="${WRANGLER:-/Volumes/AXIOMA 4tb/claude code folder/Tools/wrangler/node_modules/.bin/wrangler}"
target="${1:?preview|production}"
scripts/build-dist.sh
if [[ "$target" == "production" ]]; then
  read -r -p "Deploy to PRODUCTION axioma-corp.com (base ${BASE_REF:-working tree})? Type YES: " ok; [[ "$ok" == "YES" ]] || exit 1
  "$WRANGLER" pages deploy dist --project-name axioma-website --branch main --commit-dirty=true
else
  "$WRANGLER" pages deploy dist --project-name axioma-website --branch masterclass-preview --commit-dirty=true
fi
