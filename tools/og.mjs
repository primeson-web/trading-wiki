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
	return { id, title, label, look: id === 'passport' ? id : lookOf(id, sec) };
});
pages.push({ id: 'index', title: 'Трейдинг без сказок. Путь с нуля, у всех на виду.', label: 'Вики по трейдингу и публичный трек', look: 'candles' });
pages.push({ id: 'firms', title: 'Проп-фирмы: цены и правила', label: 'Что сколько стоит и что можно потерять', look: 'vault' });
pages.push({ id: 'game', title: 'Выживи 30 сделок', label: 'Игра на исторических графиках', look: 'vault' });

const font = (pkg, file) => readFileSync(join(ROOT, `node_modules/${pkg}/files/${file}.woff2`)).toString('base64');
const [cyr, lat] = ['cyrillic', 'latin'].map((s) => font('@fontsource-variable/geologica', `geologica-${s}-wght-normal`));
// Кадр первого экрана для главной
const scene = `data:image/jpeg;base64,${readFileSync(join(ROOT, 'tools/og-scene.jpg')).toString('base64')}`;
const obj = (n) => `data:image/webp;base64,${readFileSync(join(ROOT, `public/obj/${n}.webp`)).toString('base64')}`;

const html = (pg) => {
const name = pg.look ?? 'candles';
return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:G;font-weight:100 900;src:url(data:font/woff2;base64,${cyr});unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}@font-face{font-family:G;font-weight:100 900;src:url(data:font/woff2;base64,${lat});unicode-range:U+0000-00FF,U+2000-206F,U+20AC,U+2122}
body{margin:0;width:1200px;height:630px;background:${pg.id === 'index' ? `url(${scene}) center/cover` : 'radial-gradient(circle at 80% 32%,#6b4c39,#2b2632 38%,#0f1018 72%)'};color:#eceaf0;font-family:G;font-weight:300;overflow:hidden;position:relative}
img{position:absolute;right:-20px;top:45px;width:540px;height:540px}
.c{position:absolute;left:64px;top:56px;bottom:56px;width:${pg.id === 'index' ? 500 : 640}px;display:flex;flex-direction:column}
.l{font-size:25px;color:#b9b7c6}
h1{font-weight:200;font-size:${pg.title.length > 40 ? 52 : 66}px;line-height:1.14;letter-spacing:-.035em;margin:auto 0}
.b{font-size:28px;color:#f2b86f}
</style></head><body><img src="${obj(name)}"${pg.id === 'index' ? ' hidden' : ''}><div class="c"><div class="l">${pg.label}</div><h1>${pg.title}</h1><div class="b">primeson fx</div></div></body></html>`;
};

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// npm run og -- tools/daily-question: только эта страница
const only = process.argv.slice(2);
for (const pg of pages.filter((p) => !only.length || only.includes(p.id))) {
	await page.setContent(html(pg));
	await page.evaluate(async () => { await document.fonts.ready; await document.images[0].decode(); });
	await page.screenshot({ path: join(OUT, `${pg.id.replaceAll('/', '--')}.png`) });
}
await browser.close();
console.log(`${pages.length} OG images`);
