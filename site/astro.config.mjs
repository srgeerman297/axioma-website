// Main pages of axioma-corp.com as static HTML. Output goes to site/dist and is merged into the
// repo's dist/ by scripts/build-dist.sh. build.format 'file' keeps the URLs (/about -> about.html).
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://axioma-corp.com',
  output: 'static',
  build: { format: 'file', inlineStylesheets: 'never' },
  compressHTML: true,
  devToolbar: { enabled: false },
});
