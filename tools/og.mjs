// Генерирует OG-картинки 1200×630 для каждой страницы в public/og/<id>.png.
// Запуск: npm run og  (нужен Chromium: npx playwright install chromium, или CHROME_PATH=/путь/к/chrome)
import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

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
	return { id, title, label };
});
pages.push({ id: 'index', title: 'Трейдинг без сказок. Путь с нуля, у всех на виду.', label: 'Вики по трейдингу и публичный трек' });
pages.push({ id: 'firms', title: 'Проп-фирмы: цены и правила', label: 'Что сколько стоит и что можно потерять' });
pages.push({ id: 'game', title: 'Выживи 30 сделок', label: 'Игра на исторических графиках' });

const fonts = ['unbounded', 'manrope'].map((n) => readFileSync(join(ROOT, `node_modules/@fontsource-variable/${n}/files/${n}-cyrillic-wght-normal.woff2`)).toString('base64'));
const latin = ['unbounded', 'manrope'].map((n) => readFileSync(join(ROOT, `node_modules/@fontsource-variable/${n}/files/${n}-latin-wght-normal.woff2`)).toString('base64'));

// Декоративные свечи справа: детерминированные, не котировки.
function candles() {
	let s = '';
	let p = 300;
	for (let i = 0; i < 26; i++) {
		const o = p;
		p += Math.sin(i * 0.7) * 22 + Math.sin(i * 2.3) * 12 - 3;
		const c = p;
		const up = c < o; // ось Y вниз
		const top = Math.min(o, c), h = Math.max(Math.abs(c - o), 4);
		const x = 730 + i * 17.5;
		const col = up ? '#19d38f' : '#ff4d5e';
		s += `<rect x="${x + 5}" y="${top - 14}" width="2" height="${h + 28}" fill="${col}" opacity=".7"/><rect x="${x}" y="${top}" width="12" height="${h}" rx="2" fill="${col}"/>`;
	}
	return s;
}

const html = (pg) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:U;src:url(data:font/woff2;base64,${fonts[0]})}@font-face{font-family:U;src:url(data:font/woff2;base64,${latin[0]})}
@font-face{font-family:M;src:url(data:font/woff2;base64,${fonts[1]})}@font-face{font-family:M;src:url(data:font/woff2;base64,${latin[1]})}
body{margin:0;width:1200px;height:630px;background:radial-gradient(ellipse at 80% 60%,#0c2a22,#05070b 60%);color:#e8edf5;font-family:M;overflow:hidden;position:relative}
svg{position:absolute;inset:0;opacity:.55;filter:drop-shadow(0 0 12px #19d38f66)}
.c{position:absolute;left:72px;top:64px;bottom:64px;width:610px;display:flex;flex-direction:column}
.l{font-size:24px;color:#8b97a8;letter-spacing:.04em}
h1{font-family:U;font-weight:700;font-size:${pg.title.length > 40 ? 52 : 64}px;line-height:1.08;letter-spacing:-.02em;margin:auto 0}
.b{font-family:U;font-weight:700;font-size:30px}.b span{color:#19d38f}
</style></head><body><svg viewBox="0 0 1200 630">${candles()}</svg><div class="c"><div class="l">${pg.label}</div><h1>${pg.title}</h1><div class="b">primeson fx<span>.</span></div></div></body></html>`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const pg of pages) {
	await page.setContent(html(pg));
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: join(OUT, `${pg.id.replaceAll('/', '--')}.png`) });
}
await browser.close();
console.log(`${pages.length} OG images`);
