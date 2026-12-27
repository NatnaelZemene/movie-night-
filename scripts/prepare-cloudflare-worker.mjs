import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(root, 'dist', '_worker.js');

await mkdir(dirname(target), { recursive: true });
await copyFile(resolve(root, 'cloudflare', 'pages-worker.js'), target);
console.log('Prepared the Pages Function bundle in dist/_worker.js');
