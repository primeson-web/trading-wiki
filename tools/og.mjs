// Генерирует OG-картинки 1200×630 для каждой страницы в public/og/<id>.png.
// Запуск: npm run og  (нужен Chromium: npx playwright install chromium, или CHROME_PATH=/путь/к/chrome)
import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { lookOf } from '../src/lib/page-look.ts';

const ROOT = new URL('..', import.meta.url).pathname;
const DOCS = join(ROOT, 'src/content/docs');
const OUT = join(ROOT, 'public/og');
mkdirSync(OUT, { recursive: true });

const SECTIONS = { basics: 'Основы рынка', markets: 'Рынки', orders: 'Ордера', risk: 'Риск-менеджмент', analysis: 'Анализ', economy: 'Новости и экономика', why: 'Почему так', psychology: 'Психология', prop: 'Проп-трейдинг' };

function walk(d) {
	return readdirSync(d).flatMap((f) => {
		const p = join(d, f);
		return statSync(p).isDirectory() ? walk(p) : /\.mdx?$/.test(f) ? [p] : [];
	});
}

const pages = walk(DOCS).map((p) => {
	const src = readFileSync(p, 'utf8');
	const title = JSON.parse(`"${(src.match(/^title:\s*"?(.*?)"?\s*$/m) || [, ''])[1].replace(/"/g, '\\"')}"`);
	let id = relative(DOCS, p).replace(/\.mdx?$/, '').replace(/\/index$/, '');
	const sec = (src.match(/^section:\s*(\w+)/m) || [])[1];
	const parts = id.split('/');
	const label = sec ? `Вики · ${SECTIONS[sec]}` : parts[0] === 'wiki' ? 'Вики' : 'primeson fx';
	return { id, title, label, look: lookOf(id, sec) };
});
pages.push({ id: 'index', title: 'Трейдинг без сказок. Путь с нуля, у всех на виду.', label: 'Вики по трейдингу и публичный трек', look: ['candles', 'cobalt'] });
pages.push({ id: 'game', title: 'Выживи 30 сделок', label: 'Игра на исторических графиках', look: ['gamepad', 'coral'] });

const fonts = ['unbounded', 'manrope'].map((n) => readFileSync(join(ROOT, `node_modules/@fontsource-variable/${n}/files/${n}-cyrillic-wght-normal.woff2`)).toString('base64'));
const latin = ['unbounded', 'manrope'].map((n) => readFileSync(join(ROOT, `node_modules/@fontsource-variable/${n}/files/${n}-latin-wght-normal.woff2`)).toString('base64'));

const TONE = { cobalt: ['#3a2bff', '#fff'], lime: ['#c8ff2e', '#17132e'], pink: ['#ffb0ea', '#17132e'], coral: ['#ff5436', '#17132e'] };
const obj = (n) => `data:image/webp;base64,${readFileSync(join(ROOT, `public/obj/${n}.webp`)).toString('base64')}`;

const html = (pg) => {
const [name, tone] = pg.look ?? ['bubble', 'cobalt'], [bg, fg] = TONE[tone];
return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:U;src:url(data:font/woff2;base64,${fonts[0]})}@font-face{font-family:U;src:url(data:font/woff2;base64,${latin[0]})}
@font-face{font-family:M;src:url(data:font/woff2;base64,${fonts[1]})}@font-face{font-family:M;src:url(data:font/woff2;base64,${latin[1]})}
body{margin:0;width:1200px;height:630px;background:${bg};color:${fg};font-family:M;overflow:hidden;position:relative}
img{position:absolute;right:-20px;top:45px;width:540px;height:540px}
.c{position:absolute;left:64px;top:56px;bottom:56px;width:640px;display:flex;flex-direction:column}
.l{font-size:25px;font-weight:600}
h1{font-family:U;font-weight:800;font-size:${pg.title.length > 40 ? 50 : 62}px;line-height:1.04;letter-spacing:-.04em;margin:auto 0}
.b{font-family:U;font-weight:700;font-size:30px}
</style></head><body><img src="${obj(name)}"><div class="c"><div class="l">${pg.label}</div><h1>${pg.title}</h1><div class="b">primeson fx</div></div></body></html>`;
};

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const pg of pages) {
	await page.setContent(html(pg));
	await page.evaluate(async () => { await document.fonts.ready; await document.images[0].decode(); });
	await page.screenshot({ path: join(OUT, `${pg.id.replaceAll('/', '--')}.png`) });
}
await browser.close();
console.log(`${pages.length} OG images`);
