import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const app = path.join(root, 'app');
export const scratch = path.join(root, '.packaging');
export const requireApp = createRequire(path.join(app, 'package.json'));

export function json(file) {
  return JSON.parse(readFileSync(file, 'utf-8'));
}

export function run(command, args, { cwd = root, env = process.env } = {}) {
  console.log('>', command, ...args);
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status ?? result.signal}`);
}

export async function frontendOutput() {
  const explicit = process.env.PACKAGING_WEB_DIR;
  let configured;
  if (!explicit) {
    try {
      const vite = await import(pathToFileURL(requireApp.resolve('vite')));
      const config = await vite.resolveConfig({ root: app }, 'build', 'production');
      configured = path.resolve(config.root, config.build.outDir);
    } catch (error) {
      console.warn('Unable to resolve Vite output from its config:', error.message);
    }
  }
  const candidates = explicit ? [path.resolve(app, explicit)] :
    [configured, path.join(app, 'dist'), path.join(app, 'www')].filter(Boolean);
  const output = candidates.find(candidate => existsSync(path.join(candidate, 'index.html')));
  if (!output) throw new Error(`Web build did not produce index.html in ${candidates.join(', ')}. Set PACKAGING_WEB_DIR to its output directory.`);
  const relative = path.relative(app, output);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('The web build output must be a subdirectory of app/.');
  }
  return output;
}
