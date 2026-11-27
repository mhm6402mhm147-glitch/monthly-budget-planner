import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { app, json, root, run, scratch } from './frontend.mjs';

const platforms = {
  win32: { slug: 'windows', targets: ['nsis', 'msi'], extensions: ['.exe', '.msi'] },
  darwin: { slug: 'macos', targets: ['app', 'dmg'], extensions: ['.dmg'] },
  linux: { slug: 'linux', targets: ['appimage', 'deb'], extensions: ['.appimage', '.deb'] },
};
const platform = platforms[process.platform];
if (!platform) throw new Error(`Unsupported Tauri build platform ${process.platform}`);

const tauri = path.join(root, 'src-tauri');
const configPath = path.join(tauri, 'tauri.conf.json');
if (!existsSync(configPath) || !existsSync(path.join(tauri, 'Cargo.toml'))) {
  throw new Error('Expected src-tauri/tauri.conf.json and src-tauri/Cargo.toml.');
}

const paths = [app, root, path.join(scratch, 'tools')].map(dir => path.join(dir, 'node_modules', '@tauri-apps', 'cli', 'package.json'));
const cliManifest = paths.find(existsSync);
if (!cliManifest) {
  throw new Error('Install @tauri-apps/cli in app/ or in the repository root, matching the src-tauri Rust major version.');
}
const cli = json(cliManifest);
const major = Number(cli.version.split('.')[0]);
if (major !== 2) {
  throw new Error(`This project requires @tauri-apps/cli v2 to match the Rust project; found ${cli.version}.`);
}
const cliPath = path.join(path.dirname(cliManifest), typeof cli.bin === 'string' ? cli.bin : cli.bin.tauri);

run(process.execPath, [path.join(root, 'scripts', 'packaging', 'fix-tauri-config.mjs'), configPath]);

const bundle = {
  active: true,
  targets: platform.targets,
  createUpdaterArtifacts: false,
  ...(process.platform === 'win32' ? { windows: { certificateThumbprint: null, signCommand: null } } : {}),
  ...(process.platform === 'darwin' ? { macOS: { signingIdentity: null } } : {}),
};
// Keep the real build hook. Resolving a Vite module here is unnecessary because
// this repo's output directory is app/dist, declared in the Tauri config itself.
const overlay = { bundle };
mkdirSync(scratch, { recursive: true });
const overlayPath = path.join(scratch, `tauri-${platform.slug}.json`);
writeFileSync(overlayPath, JSON.stringify(overlay, null, 2) + '\n');

const target = path.join(scratch, 'tauri-target');
const env = { ...process.env, CARGO_TARGET_DIR: target,
  TAURI_APP_PATH: tauri, TAURI_FRONTEND_PATH: app };
const args = ['build', '--config', overlayPath];
// Invoke the project's npm-installed Tauri CLI directly, from the frontend
// directory. The environment locates the separate Rust project explicitly.
run(process.execPath, [cliPath, ...args], { cwd: app, env });
const builtIndex = path.resolve(tauri, json(configPath).build.frontendDist, 'index.html');
if (!existsSync(builtIndex)) {
  throw new Error(`The build:web hook did not create ${builtIndex}. Set PACKAGING_WEB_DIR to the actual output.`);
}

const artifact = path.join(scratch, 'artifacts', `tauri-${platform.slug}`);
mkdirSync(artifact, { recursive: true });
const emitted = new Set();

function collect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name.endsWith('.app') && process.platform === 'darwin'
        && path.basename(dir) === 'macos') {
      const destination = path.join(artifact, entry.name + '.zip');
      run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', absolute, destination]);
      emitted.add('.app.zip');
    } else if (entry.isDirectory()) collect(absolute);
    else if (entry.isFile() && platform.extensions.includes(path.extname(entry.name).toLowerCase())) {
      cpSync(absolute, path.join(artifact, entry.name));
      emitted.add(path.extname(entry.name).toLowerCase());
    }
  }
}

// Cargo may insert a Rust target triple before release/ if the project sets a target.
for (const base of [target, ...readdirSync(target, { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => path.join(target, entry.name))]) {
  const directory = path.join(base, 'release', 'bundle');
  if (existsSync(directory)) collect(directory);
}
for (const extension of [...platform.extensions, ...(process.platform === 'darwin' ? ['.app.zip'] : [])]) {
  if (!emitted.has(extension)) throw new Error(`Tauri did not produce the expected ${extension} bundle.`);
}
console.log('Tauri artifacts:', artifact);
