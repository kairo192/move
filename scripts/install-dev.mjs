// Installs the built panel into After Effects for development / unsigned use.
//
//   npm run install:ae               symlink dist/ into the CEP extensions folder
//   npm run install:ae -- --copy     copy instead of symlink
//   npm run install:ae -- --uninstall
//
// It also enables PlayerDebugMode (required to load unsigned CEP extensions).
import { cpSync, existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ID = 'com.aurafx.panel';
const CSXS_VERSIONS = [9, 10, 11, 12];
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const args = new Set(process.argv.slice(2));

function extensionsDir() {
  if (process.platform === 'darwin') return join(homedir(), 'Library/Application Support/Adobe/CEP/extensions');
  if (process.platform === 'win32') return join(process.env.APPDATA ?? join(homedir(), 'AppData/Roaming'), 'Adobe/CEP/extensions');
  throw new Error('After Effects only runs on macOS and Windows.');
}

function enableDebugMode() {
  for (const v of CSXS_VERSIONS) {
    try {
      if (process.platform === 'darwin') execSync(`defaults write com.adobe.CSXS.${v} PlayerDebugMode 1`);
      else execSync(`reg add HKCU\\Software\\Adobe\\CSXS.${v} /v PlayerDebugMode /t REG_SZ /d 1 /f`, { stdio: 'ignore' });
    } catch (e) {
      console.warn(`  ! could not set PlayerDebugMode for CSXS.${v}: ${e.message}`);
    }
  }
  console.log(`✓ PlayerDebugMode enabled for CSXS ${CSXS_VERSIONS.join(', ')}`);
}

const target = join(extensionsDir(), ID);
const exists = () => {
  try {
    lstatSync(target);
    return true;
  } catch {
    return false;
  }
};

if (args.has('--uninstall')) {
  if (exists()) rmSync(target, { recursive: true, force: true });
  console.log(`✓ removed ${target}`);
  process.exit(0);
}

if (!existsSync(join(dist, 'CSXS/manifest.xml'))) {
  console.error('dist/ is missing — run `npm run build` first.');
  process.exit(1);
}

mkdirSync(dirname(target), { recursive: true });
if (exists()) rmSync(target, { recursive: true, force: true });
if (args.has('--copy')) {
  cpSync(dist, target, { recursive: true });
  console.log(`✓ copied dist → ${target}`);
} else {
  symlinkSync(dist, target, process.platform === 'win32' ? 'junction' : 'dir');
  console.log(`✓ linked ${target} → dist (rebuilds are picked up after reopening the panel)`);
}
enableDebugMode();
console.log('\nRestart After Effects, then open Window ▸ Extensions ▸ Aura FX.');
