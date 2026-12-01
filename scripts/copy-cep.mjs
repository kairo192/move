// Copies the CEP manifest, debug config and icons next to the built panel.
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const r = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const pkg = JSON.parse(readFileSync(r('package.json'), 'utf8'));

cpSync(r('cep/CSXS'), r('dist/CSXS'), { recursive: true });
cpSync(r('cep/icons'), r('dist/icons'), { recursive: true });
cpSync(r('cep/.debug'), r('dist/.debug'));

// keep manifest versions in sync with package.json
const mf = r('dist/CSXS/manifest.xml');
writeFileSync(mf, readFileSync(mf, 'utf8').replace(/(Extension(?:Bundle)?Version|Version)="1\.0\.0"/g, `$1="${pkg.version}"`));

for (const f of ['dist/index.html', 'dist/assets/panel.js', 'dist/host/aura.jsx', 'dist/CSXS/manifest.xml']) {
  if (!existsSync(r(f))) throw new Error(`Build incomplete: missing ${f}`);
}
const html = readFileSync(r('dist/index.html'), 'utf8');
if (/type="module"/.test(html)) throw new Error('index.html still has a module script — CEP would not load it.');
console.log('CEP extension ready → dist/');
