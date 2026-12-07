import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const origin = 'https://jhonantan-cgs.github.io/Sistema-TS/';
const source = readFileSync(new URL('_templates/sistema-ts.html', root), 'utf8');
const html = source
  .replace('<head>', '<head>\n  <base href="' + origin + '" target="_blank">')
  .replace(/<script>\s*if \('serviceWorker' in navigator\)[\s\S]*?<\/script>/, '')
  .replace('assets/app-core.js?v=2.1.1', 'assets/app-core.js?v=2.1.6')
  .replace('        <p class="brand-subtitle">Segurança do Trabalho</p>',
    '        <p class="brand-subtitle">Segurança do Trabalho</p>\n        <p class="page-description"><?= email ?></p>');
writeFileSync(fileURLToPath(new URL('apps-script/SistemaTS.html', root)), html);
