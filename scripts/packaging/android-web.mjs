import { cpSync, rmSync } from 'node:fs';
import path from 'node:path';
import { app, frontendOutput } from './frontend.mjs';

const output = await frontendOutput();
const webDir = path.join(app, 'www');
if (output !== webDir) {
  if (path.relative(webDir, output).split(path.sep)[0] !== '..') {
    throw new Error('The frontend build directory cannot be nested under www/.');
  }
  rmSync(webDir, { recursive: true, force: true });
  cpSync(output, webDir, { recursive: true });
}
console.log('Capacitor web assets:', webDir);
