// Builds a signed .zxp installer with Adobe's ZXPSignCmd.
//
//   ZXP_PASSWORD=… npm run package
//
// Env:
//   ZXPSIGNCMD    path to ZXPSignCmd (default: on PATH)
//   ZXP_CERT      .p12 certificate (default: ./certs/aura-fx.p12, created self-signed if missing)
//   ZXP_PASSWORD  certificate password (required)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const bin = process.env.ZXPSIGNCMD ?? 'ZXPSignCmd';
const cert = process.env.ZXP_CERT ?? join(root, 'certs/aura-fx.p12');
const password = process.env.ZXP_PASSWORD;
if (!password) {
  console.error('Set ZXP_PASSWORD (and optionally ZXP_CERT / ZXPSIGNCMD). See README › Packaging.');
  process.exit(1);
}
if (!existsSync(join(root, 'dist/CSXS/manifest.xml'))) {
  console.error('dist/ is missing — run `npm run build` first.');
  process.exit(1);
}
const run = (args) => execFileSync(bin, args, { stdio: 'inherit' });

if (!existsSync(cert)) {
  mkdirSync(dirname(cert), { recursive: true });
  console.log('Creating a self-signed certificate…');
  run(['-selfSignedCert', 'US', 'CA', 'Aura FX', 'Aura FX', password, cert]);
}
const out = join(root, 'release', `AuraFX-${pkg.version}.zxp`);
mkdirSync(dirname(out), { recursive: true });
rmSync(out, { force: true });
run(['-sign', join(root, 'dist'), out, cert, password, '-tsa', 'http://timestamp.digicert.com']);
console.log(`✓ ${out}`);
