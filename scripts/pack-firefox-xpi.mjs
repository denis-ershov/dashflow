import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const version = pkg.version;

const zipPath = resolve(root, '.output', `dashflow-${version}-firefox.zip`);
const xpiPath = resolve(root, '.output', `dashflow-${version}-firefox.xpi`);

if (!existsSync(zipPath)) {
  console.error(`Не найден Firefox ZIP-архив: ${zipPath}`);
  process.exit(1);
}

copyFileSync(zipPath, xpiPath);
const bytes = statSync(xpiPath).size;
console.log(`Собран Firefox XPI: .output/dashflow-${version}-firefox.xpi (${(bytes / 1024).toFixed(1)} КБ)`);
