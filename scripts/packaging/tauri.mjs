import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { app, frontendOutput, json, root, run, scratch } from './frontend.mjs';

const platforms = {
  win32: { slug: 'windows', targets: ['nsis', 'msi'], extensions: ['.exe', '.msi'] },
  darwin: { slug: 'macos', targets: ['app', 'dmg'], extensions: ['.dmg'] },
  linux: { slug: 'linux', targets: ['appimage', 'deb'], extensions: ['.appimage', '.deb'] },
};
const platform = platforms[process.platform];
if (!platform) throw new Error(`Unsupported Tauri build platform ${process.platform}`);

const tauri = path.join(root, 'src-tauri');
const configPath = ['tauri.conf.json', 'tauri.conf.json5', 'Tauri.toml']
  .map(filename => path.join(tauri, filename)).find(existsSync);
if (!configPath || !existsSync(path.join(tauri, 'Cargo.toml'))) {
  throw new Error('The repository must contain its existing src-tauri scaffold and configuration.');
}

const paths = [app, root, path.join(scratch, 'tools')].map(dir => path.join(dir, 'node_modules', '@tauri-apps', 'cli', 'package.json'));
const cliManifest = paths.find(existsSync);
if (!cliManifest) {
  throw new Error('Install @tauri-apps/cli in app/ or in the repository root, matching the src-tauri Rust major version.');
}
const cli = json(cliManifest);
const major = Number(cli.version.split('.')[0]);
if (major !== 1 && major !== 2) throw new Error(`Unsupported Tauri CLI version: ${cli.version}`);
const cliPath = path.join(path.dirname(cliManifest), typeof cli.bin === 'string' ? cli.bin : cli.bin.tauri);

const built = await frontendOutput();
const frontend = path.relative(tauri, built).split(path.sep).join('/');
const bundle = { active: true, targets: platform.targets,
  ...(process.platform === 'win32' ? { windows: {
    certificateThumbprint: null, ...(major === 2 ? { signCommand: null } : {}),
  } } : {}),
  ...(process.platform === 'darwin' ? { macOS: { signingIdentity: null } } : {}),
};
const overlay = major === 2 ? {
  build: { beforeBuildCommand: null, frontendDist: frontend },
  bundle: { ...bundle, createUpdaterArtifacts: false },
} : {
  build: { beforeBuildCommand: null, distDir: frontend },
  tauri: { bundle, updater: { active: false } },
};
mkdirSync(scratch, { recursive: true });
const overlayPath = path.join(scratch, `tauri-${platform.slug}.json`);
writeFileSync(overlayPath, JSON.stringify(overlay, null, 2) + '\n');

const target = path.join(scratch, 'tauri-target');
const env = { ...process.env, CARGO_TARGET_DIR: target,
  TAURI_APP_PATH: tauri, TAURI_FRONTEND_PATH: app };
const args = ['build', '--config', overlayPath];
// Use the existing npm script on v2 when it is the standard CLI delegate.
// Otherwise invoke that same installed CLI from the repository root.
const manifest = json(path.join(app, 'package.json'));
if (major === 2 && manifest.scripts?.tauri?.trim() === 'tauri') {
  if (process.platform === 'win32') {
    // Pass arguments without cmd.exe interpolation, including spaces in the checkout path.
    const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (existsSync(npmCli)) run(process.execPath, [npmCli, 'run', 'tauri', '--', ...args], { cwd: app, env });
    else run(process.execPath, [cliPath, ...args], { env });
  } else run('npm', ['run', 'tauri', '--', ...args], { cwd: app, env });
} else run(process.execPath, [cliPath, ...args], { env });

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
