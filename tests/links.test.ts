import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { FIRST, MISTAKES, NEXT, pageOf, PRACTICE, readFor, stepsFor } from '../src/data/links.ts';
import { EVENTS } from '../src/data/market-map.ts';
import { TAGS } from '../src/lib/review.ts';

const DOCS = new URL('../src/content/docs/', import.meta.url).pathname;
const has = (page: string) => ['.mdx', '.md', '/index.mdx', '/index.md'].some((x) => existsSync(DOCS + page + x)) || existsSync(new URL(`../src/pages/${page}/index.astro`, import.meta.url).pathname);
const list = (dir: string) => readdirSync(DOCS + dir).filter((f) => /\.mdx?$/.test(f) && !f.startsWith('index.')).map((f) => f.replace(/\.mdx?$/, ''));
const all = [...Object.values(PRACTICE).flat(), ...Object.values(NEXT).flat(), ...Object.values(MISTAKES)];

test('у каждой статьи есть практика, а в списке нет удалённых статей', () => {
	const articles = readdirSync(DOCS + 'wiki').flatMap((s) => list(`wiki/${s}`).map((a) => `wiki/${s}/${a}`));
	assert.deepEqual(Object.keys(PRACTICE).sort(), articles.sort());
});
test('каждый переход ведёт на страницу, которая есть', () => {
	for (const s of all) assert.ok(has(pageOf(s.to)), s.to);
	for (const id of Object.keys(NEXT)) assert.ok(has(`tools/${id}`), id);
});
test('настройки в ссылках понимают сами инструменты', () => {
	const keys = new Set(EVENTS.flatMap((e) => e.outcomes.map((o) => `${e.id}-${o.id}`)));
	for (const s of all) {
		const q = new URL(s.to, 'https://x').searchParams;
		if (q.has('e')) assert.ok(keys.has(q.get('e')!), s.to);
		if (pageOf(s.to) === 'tools/mistake-cost') assert.ok(['stop', 'lot', 'early', 'revenge'].some((h) => q.get(`${h}On`) === '1'), s.to);
	}
});
test('ошибки из разбора партии все разобраны', () => assert.deepEqual(Object.keys(MISTAKES).sort(), Object.keys(TAGS).sort()));
test('у каждого инструмента есть следующий шаг, у раздела практика без повторов', () => {
	for (const id of Object.keys(NEXT)) assert.ok(NEXT[id].every((s) => pageOf(s.to) !== `tools/${id}`), id);
	for (const [page, ids] of Object.entries(FIRST)) { assert.ok(has(page), page); for (const id of ids) assert.ok(id in PRACTICE, id); assert.deepEqual(readFor(page).slice(0, ids.length), ids); }
	const pages = stepsFor('economy').map((s) => pageOf(s.to));
	assert.equal(new Set(pages).size, pages.length);
});
