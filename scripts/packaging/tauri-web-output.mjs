import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app } from './frontend.mjs';

export async function desktopOutput() {
  const manifestPath = path.join(app, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const buildScript = manifest.scripts?.['build:web'];
  if (!buildScript) throw new Error('app/package.json must define the existing build:web script.');

  const explicit = process.env.PACKAGING_WEB_DIR;
  // Read common Vite CLI options, which override vite.config.ts.
  const cliOption = (name) => {
    const match = buildScript.match(new RegExp('(?:^|\\s)' + name + '(?:=|\\s+)(?:"([^"]+)"|\x27([^\x27]+)\x27|([^\\s;&|]+))'));
    return match && (match[1] ?? match[2] ?? match[3]);
  };
  let output;
  if (explicit) {
    output = path.resolve(app, explicit);
  } else {
    const requireApp = createRequire(manifestPath);
    const vitePackagePath = requireApp.resolve('vite/package.json');
    const vitePackage = JSON.parse(readFileSync(vitePackagePath, 'utf8'));
    // Vite 5 exported "." as an object ({ import: "..." }); Vite 7 exports
    // it as a plain string ("./dist/node/index.js"). Accept both, then
    // fall back to the package "module"/"main" fields.
    const dot = vitePackage.exports?.['.'];
    let entry;
    if (typeof dot === 'string') entry = dot;
    else if (dot && typeof dot === 'object') entry = typeof dot.import === 'string' ? dot.import : dot.import?.default;
    if (!entry) entry = vitePackage.module || vitePackage.main;
    if (!entry) throw new Error(`Cannot locate Vite's ESM entry for version ${vitePackage.version}.`);
    const vite = await import(pathToFileURL(path.resolve(path.dirname(vitePackagePath), entry)));
    if (typeof vite.resolveConfig !== 'function') throw new Error('Expected resolveConfig in Vite’s ESM entry.');
    const configFile = cliOption('--config');
    const cwd = process.cwd();
    try {
      process.chdir(app);
      const config = await vite.resolveConfig({
        root: app,
        ...(configFile ? { configFile: path.resolve(app, configFile) } : {}),
      }, 'build', cliOption('--mode') ?? 'production', 'production');
      output = path.resolve(config.root, cliOption('--outDir') ?? config.build.outDir);
    } finally {
      process.chdir(cwd);
    }
  }
  return output;
}
