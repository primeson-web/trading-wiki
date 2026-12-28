// Картинки-заглушки предметов (public/obj): их видно до запуска 3D, без WebGL и при «уменьшить движение». Запуск: npm run objects
import { chromium } from 'playwright';
import { rolldown } from 'rolldown';
import sharp from 'sharp';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';

const entry = 'src/scripts/.shoot.js';
writeFileSync(entry, "import { shoot } from './atelier.js'; import { BUILD } from './objects.js'; Object.assign(window, { shoot, NAMES: Object.keys(BUILD) });");
const { output } = await (await rolldown({ input: entry, plugins: [{ name: 'rock', resolveId: (id) => (id.endsWith('rock-512.webp?url') ? '\0rock' : null), load: (id) => (id === '\0rock' ? `export default 'data:image/webp;base64,${readFileSync('src/data/rock-512.webp').toString('base64')}'` : null) }] })).generate({ format: 'iife' });
rmSync(entry);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.setContent('<!doctype html>');
await page.addScriptTag({ content: output[0].code });
const only = process.argv.slice(2);
for (const n of only.length ? only : await page.evaluate(() => NAMES)) {
	const url = await page.evaluate((x) => shoot(x, 720), n);
	await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 84, alphaQuality: 92 }).toFile(`public/obj/${n}.webp`);
	console.log(n);
}
await browser.close();
