// Собрать демо в один файл demo/dist/index.html (esbuild приходит вместе с wrangler).
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const r = await build({ entryPoints: [root + 'demo/app.ts'], bundle: true, write: false, format: 'iife', charset: 'utf8', target: 'es2022' });
mkdirSync(root + 'demo/dist', { recursive: true });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
writeFileSync(root + 'demo/dist/index.html', readFileSync(root + 'demo/index.html', 'utf8').replace('/*APP*/', () => js));
