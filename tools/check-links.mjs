// Проверяет собранный сайт: каждая внутренняя ссылка и якорь ведут на то, что есть. Запуск после npm run build.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const base = (process.env.BASE_PATH ?? '/trading-wiki').replace(/\/$/, '');
const pages = new Map();
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.html')) pages.set(p, readFileSync(p, 'utf8')); } })('dist');
const ids = new Map([...pages].map(([p, s]) => [p, new Set([...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
let count = 0; const bad = new Set();
for (const [from, html] of pages) {
	const here = '/' + from.slice(5).replace(/index\.html$/, '');
	for (const [, raw] of html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) {
		if (/^(https?:|mailto:|tel:)/.test(raw)) continue;
		count++;
		const u = new URL(raw.replaceAll('&amp;', '&'), 'https://x' + base + here);
		if (!u.pathname.startsWith(base + '/')) { bad.add(`${here} → ${raw} (мимо базового адреса)`); continue; }
		const path = 'dist' + decodeURI(u.pathname.slice(base.length)), file = path.endsWith('/') ? path + 'index.html' : path;
		if (!existsSync(file)) bad.add(`${here} → ${raw}`);
		else if (u.hash && ids.has(file) && !ids.get(file).has(decodeURIComponent(u.hash.slice(1)))) bad.add(`${here} → ${raw} (нет якоря)`);
	}
}
console.log(`${pages.size} страниц, ${count} внутренних ссылок, битых: ${bad.size}`);
for (const b of bad) console.log(b);
process.exit(bad.size ? 1 : 0);
