// Рендерит картинки 3D-предметов из src/scripts/models.ts в public/obj/*.webp.
// Запускать после изменения предметов: npm run objects
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import sharp from 'sharp';

const server = await createServer({ configFile: false, root: process.cwd(), server: { port: 4399 }, logLevel: 'error', optimizeDeps: { include: ['three'] } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>objects</title>' }));
await page.goto('http://localhost:4399/blank');
const shots = await page.evaluate(async () => {
	const { posters } = await import('/src/scripts/posters.ts');
	return posters(640);
});
mkdirSync('public/obj', { recursive: true });
for (const [name, url] of shots) await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(480).webp({ quality: 82 }).toFile(`public/obj/${name}.webp`);
console.log(`objects: ${shots.length}`);
await browser.close();
await server.close();
