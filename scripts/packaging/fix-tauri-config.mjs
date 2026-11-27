// Update the existing config in place without reconstructing private app metadata.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { root } from './frontend.mjs';
import { desktopOutput } from './tauri-web-output.mjs';

const configPath = process.argv[2] || fileURLToPath(new URL('../../src-tauri/tauri.conf.json', import.meta.url));
const input = readFileSync(configPath, 'utf8').replace(/^\uFEFF/, '');
const config = JSON.parse(input);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

if (!isRecord(config) || 'tauri' in config || typeof config.identifier !== 'string') {
  throw new Error('Expected an existing Tauri v2 configuration with its original identifier.');
}
config.build ??= {};
config.bundle ??= {};
if (!isRecord(config.build) || !isRecord(config.bundle)) {
  throw new Error('Expected build and bundle to be JSON objects.');
}
const { description } = config.bundle;
if (typeof description === 'string' && description.trim()) {
  if (config.bundle.shortDescription == null) {
    config.bundle.shortDescription = description;
  } else if (config.bundle.longDescription == null && config.bundle.shortDescription !== description) {
    config.bundle.longDescription = description;
  }
}
delete config.bundle.description;
const output = await desktopOutput();
const relative = path.relative(root, output);
const first = relative.split(path.sep)[0];
if (!relative || relative === 'app' || first === '..' || path.isAbsolute(relative) ||
    ['.git', 'node_modules', 'src-tauri'].includes(first)) {
  throw new Error('The Vite output must be a dedicated directory inside the repository.');
}
config.build.frontendDist = path.relative(path.dirname(path.resolve(configPath)), output).split(path.sep).join('/');
// tauri.mjs sets TAURI_FRONTEND_PATH to app/ for this hook.
config.build.beforeBuildCommand = 'npm run build:web';

const next = JSON.stringify(config, null, 2) + '\n';
if (input !== next) writeFileSync(configPath, next);
console.log('Tauri v2 configuration ready:', configPath);
