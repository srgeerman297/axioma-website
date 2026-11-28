#!/usr/bin/env bash
# Assemble the static site into dist/ (only publishable files).
#   BASE_REF=<git ref>  take the existing site pages from that commit instead of the
#                       working tree (e.g. the commit currently live in production),
#                       then add the masterclass on top.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist

if [[ -n "${BASE_REF:-}" ]]; then
  git archive "$BASE_REF" -- '*.html' _redirects robots.txt sitemap.xml assets | tar -x -C dist
  # Masterclass sitemap entry on top of the base sitemap.
  grep -q 'ai-compliance-masterclass-2026' dist/sitemap.xml || sed -i '' \
    's|</urlset>|  <url><loc>https://axioma-corp.com/ai-compliance-masterclass-2026/</loc><priority>0.9</priority></url>\n</urlset>|' dist/sitemap.xml
  grep -q '/press/' dist/sitemap.xml || sed -i '' \
    's|</urlset>|  <url><loc>https://axioma-corp.com/press/</loc><priority>0.5</priority></url>\n</urlset>|' dist/sitemap.xml
  grep -q '/managed-finance/' dist/sitemap.xml || sed -i '' \
    's|</urlset>|  <url><loc>https://axioma-corp.com/managed-finance/</loc><priority>0.9</priority></url>\n</urlset>|' dist/sitemap.xml
  grep -q '/risk-intelligence/' dist/sitemap.xml || sed -i '' \
    's|</urlset>|  <url><loc>https://axioma-corp.com/risk-intelligence/</loc><priority>0.9</priority></url>\n</urlset>|' dist/sitemap.xml
  grep -q '/biometric-intelligence/' dist/sitemap.xml || sed -i '' \
    's|</urlset>|  <url><loc>https://axioma-corp.com/biometric-intelligence/</loc><priority>0.9</priority></url>\n</urlset>|' dist/sitemap.xml
  cp _headers dist/
  # Pages deliberately updated beyond the base commit (reviewed, intended for production).
  for f in ${LIVE_OVERRIDES:-courses.html}; do cp "$f" dist/; done
  cp assets/axioma-wordmark.png assets/og-aic26.png assets/axioma-preloader.mp4 dist/assets/
  cp -R assets/press assets/img assets/docs assets/vendor dist/assets/
  cp 404.html favicon.ico dist/
else
  cp -- *.html favicon.ico _headers _redirects robots.txt sitemap.xml dist/
  cp -R assets dist/
fi

cp -R ai-compliance-masterclass-2026 masterclass-admin press managed-finance risk-intelligence biometric-intelligence dist/
node scripts/patch-preloader.mjs dist
node scripts/patch-footer.mjs dist
node scripts/patch-risk-intelligence.mjs dist
node scripts/patch-biometric-intelligence.mjs dist
node scripts/patch-assets.mjs dist
node scripts/patch-nav.mjs dist
node scripts/patch-contact-form.mjs dist
echo "dist/ ready${BASE_REF:+ (base $BASE_REF)}: $(find dist -type f | wc -l | tr -d ' ') files"
