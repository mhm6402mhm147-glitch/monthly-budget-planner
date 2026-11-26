import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { app, root, scratch, json } from './frontend.mjs';

for (const base of [app, root, path.join(scratch, 'tools')]) {
  const manifest = path.join(base, 'node_modules', '@tauri-apps', 'cli', 'package.json');
  if (existsSync(manifest)) {
    console.log(json(manifest).version.split('.')[0]);
    process.exit(0);
  }
}

for (const base of [path.join(root, 'src-tauri'), root]) {
  const lock = path.join(base, 'Cargo.lock');
  if (!existsSync(lock)) continue;
  const match = readFileSync(lock, 'utf8').match(/^name\s*=\s*"tauri"\r?\nversion\s*=\s*"([12])\./m);
  if (match) {
    console.log(match[1]);
    process.exit(0);
  }
}
const cargo = path.join(root, 'src-tauri', 'Cargo.toml');
const match = existsSync(cargo) && readFileSync(cargo, 'utf8')
  .match(/^tauri\s*=\s*(?:\{\s*version\s*=\s*)?"[~^=]?([12])(?:\.|")/m);
if (!match) throw new Error('Cannot determine the Tauri major. Declare a matching @tauri-apps/cli in package.json.');
console.log(match[1]);
