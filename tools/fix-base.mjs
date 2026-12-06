// После сборки добавляет base-путь (например /trading-wiki) к ссылкам вида href="/..." в HTML.
// Нужно для GitHub Pages без своего домена: ссылки в статьях и компонентах пишутся от корня.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const base = (process.env.BASE_PATH ?? '/trading-wiki').replace(/\/$/, '');
if (!base) process.exit(0);
const esc = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const re = new RegExp(`(\\s(?:href|src|action|poster)=["'])/(?!/|${esc.slice(1)}(?:/|["']))`, 'g');
let files = 0, hits = 0;
function walk(d) {
	for (const f of readdirSync(d)) {
		const p = join(d, f);
		if (statSync(p).isDirectory()) walk(p);
		else if (f.endsWith('.html')) {
			const s = readFileSync(p, 'utf8');
			const out = s.replace(re, (_, a) => { hits++; return `${a}${base}/`; });
			if (out !== s) { writeFileSync(p, out); files++; }
		}
	}
}
walk('dist');
console.log(`fix-base: ${hits} links in ${files} files → ${base}/`);
