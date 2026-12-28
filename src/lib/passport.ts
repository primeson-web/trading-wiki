// Паспорт трейдера: статьи, викторины, тренажёр и игра складываются в очки, уровень и штампы.
// Чистые функции, без DOM. Проверка: tests/passport.test.ts. Всё хранится только в браузере читателя.
import { answers, KEY as DAILY, score } from './question.ts';
import { TOTAL } from './survive.ts';

type Store = Pick<Storage, 'getItem'>;
/** quiz: сколько вопросов в викторине, 0 если её нет. */
export interface Article { id: string; title: string; section: string; quiz: number }
export interface Section { id: string; name: string }
export interface Level { n: number; name: string; from: number; /** Кроме очков: сколько штампов разделов и какие особые. */ sections: number; stamps: string[] }
/** Условие следующего уровня. */
export interface Need { text: string; ok: boolean; stamp?: string }
/** need и have: сколько нужно и сколько есть. fresh: сколько статей раздела вышло уже после штампа. */
export interface Stamp { id: string; name: string; have: number; need: number; date: string | null; how: string; fresh: number }
export interface Points { read: number; quiz: number; again: number; trainer: number; game: number; tools: number; daily: number }
export interface Counts { articles: number; perfect: number; best: number; clean: number; games: number; again: number }
/** days: очки на конец дня, из них рисуется график. */
export interface Saved { name: string; since: string; stamps: Record<string, string>; days: Record<string, number>; level: number }
export interface Passport { points: number; by: Points; counts: Counts; level: Level; next: Level | null; /** Доля пути до следующего уровня, 0..1 */ part: number; needs: Need[]; stamps: Stamp[] }

/** Короткий вид списка статей для страниц, где названия не нужны. */
export const pack = (list: Article[]) => list.map((a) => [a.id, a.quiz] as [string, number]);
export const unpack = (list: [string, number][]): Article[] => list.map(([id, quiz]) => ({ id, quiz, title: '', section: id.split('/')[1] }));
export const KEY = 'pfx-passport', READ = 'pfx-read', REVIEW = 'pfx-review', USED = 'pfx-tools';
/** Пороги в очках, а не в доле сайта: новые статьи не понижают уровень. С третьего уровня одного чтения мало, нужны штампы. */
export const LEVELS: Level[] = ([['Наблюдатель', 0, 0, []], ['Ученик', 40, 0, []], ['Практикант', 150, 1, []], ['Знаток', 320, 2, ['trainer']], ['Аналитик', 540, 4, ['trainer', 'neat']], ['Трейдер без сказок', 800, 6, ['trainer', 'neat', 'survive']]] as [string, number, number, string[]][]).map(([name, from, sections, stamps], i) => ({ n: i + 1, name, from, sections, stamps }));
/** Инструменты со штампом. Страница сообщает о шаге событием pfx-use, need: сколько разных шагов нужно. */
export const TOOLS: Record<string, { name: string; need: number; how: string }> = {
	'market-map': { name: 'Карта рынка', need: 5, how: 'Разбери пять разных событий на карте.' },
	'mistake-cost': { name: 'Цена ошибки', need: 3, how: 'Включи в симуляторе три разные привычки и посмотри, во что они обходятся.' },
};
/** Вопрос дня: id страницы и сколько верных ответов в свой день нужно для штампа. */
export const QUESTION = 'daily-question', RIGHT = 7;
/** Через сколько дней викторину пора повторить и сколько повторов нужно для штампа. */
export const FORGET = 14, REPEATS = 5;
const FIXED = new Set(['trainer', 'survive', 'neat', 'memory', QUESTION, ...Object.keys(TOOLS)]);
/** Вопрос дня: очко за ответ в свой день и ещё одно за верный. */
export const DAILY_CAP = 120;
/** Очки: статья до конца, вся викторина без ошибок, каждый верный ответ лучшего раунда тренажёра, сделка в игре без ошибок. */
export const PRICE = { read: 5, quiz: 10, again: 3, trainer: 5, game: 1, tool: 5 };
export const GAME_CAP = 300, AGAIN_CAP = 90;
export const TRAINER_PASS = 8;
const DAY = /^\d{4}-\d\d-\d\d$/, ART = /^wiki\/[^/]+\/[^/]+$/;

const readKey = (store: Store, key: string): any => { try { return JSON.parse(store.getItem(key) ?? 'null'); } catch { return null; } };
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const cleanName = (s: unknown) => (typeof s === 'string' ? s.replace(/[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trimStart().slice(0, 24) : '');

export function saved(store: Store): Saved {
	const s = obj(readKey(store, KEY));
	return { name: cleanName(s.name).trim(), since: typeof s.since === 'string' && DAY.test(s.since) ? s.since : '', stamps: Object.fromEntries(Object.entries(obj(s.stamps)).filter(([, d]) => typeof d === 'string' && DAY.test(d))) as Record<string, string>,
		days: Object.fromEntries(Object.entries(obj(s.days)).filter(([d, n]) => DAY.test(d) && Number.isFinite(n))) as Record<string, number>, level: Number.isInteger(s.level) ? (s.level as number) : 0 };
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** Когда викторину в последний раз прошли без ошибок и сколько раз повторили после паузы. */
export function reviews(store: Store): Record<string, { d: string; n: number }> {
	return Object.fromEntries(Object.entries(obj(readKey(store, REVIEW))).flatMap(([id, x]) => { const v = obj(x); return ART.test(id) && typeof v.d === 'string' && DAY.test(v.d) ? [[id, { d: v.d, n: Math.max(0, Math.floor(+(v.n as number)) || 0) }]] : []; }));
}
/** Повтор засчитывается, если с прошлого раза прошло две недели. */
export const reviewed = (was: { d: string; n: number } | undefined, today: string, since = '') => { const last = was?.d ?? since; return { d: today, n: (was?.n ?? 0) + (last && daysBetween(last, today) >= FORGET ? 1 : 0) }; };
export function used(store: Store): Record<string, string[]> {
	return Object.fromEntries(Object.entries(obj(readKey(store, USED))).filter(([k, v]) => k in TOOLS && Array.isArray(v)).map(([k, v]) => [k, [...new Set((v as unknown[]).filter((x): x is string => typeof x === 'string'))].slice(0, 40)]));
}

interface Game { d: string; daily: boolean; mode: string; final: number; clean: number; n: number }
function games(store: Store): Game[] {
	const log = readKey(store, 'pfx-survive-log');
	return (Array.isArray(log) ? log : []).filter((x) => x && Array.isArray(x.r)).map((x) => {
		const n = Math.min(TOTAL, x.r.length);
		return { d: DAY.test(x.d) ? x.d : '', daily: !!x.daily, mode: String(x.mode), final: +x.final || 0, n, clean: Math.max(0, Math.min(n, Math.floor(+x.clean) || 0)) };
	});
}
/** Лучшие результаты викторин: доля верных ответов. */
function quizzes(store: Store): Map<string, number> {
	const out = new Map<string, number>();
	for (const [id, x] of Object.entries(obj(readKey(store, 'pfx-quiz')))) if (ART.test(id) && Array.isArray(x) && x[1] > 0 && x[0] >= 0) out.set(id, Math.min(1, x[0] / x[1]));
	return out;
}

/** Статью закрывает викторина без ошибок. Если викторины нет, хватает чтения. */
export function progress(store: Store) {
	const quiz = quizzes(store), seen = new Set([...Object.keys(obj(readKey(store, READ))).filter((id) => ART.test(id)), ...quiz.keys()]);
	return { quiz, seen, done: (a: Article) => (a.quiz ? quiz.get(a.id) === 1 : seen.has(a.id)) };
}

/** Штампы разделов считаются для переданных статей: на странице статьи хватает её раздела. */
export function passport(store: Store, articles: Article[], sections: Section[], today: string, tools: string[] = []): Passport {
	const { quiz, seen, done } = progress(store), me = saved(store), had = me.stamps, steps = used(store), log = games(store), t = obj(readKey(store, 'pfx-trainer'));
	const best = Math.max(0, Math.min(10, Math.floor(+(t.best as number)) || 0)), clean = log.reduce((a, g) => a + g.clean, 0), ask = score(answers(store)), again = Object.values(reviews(store)).reduce((a, x) => a + x.n, 0);
	const live = Object.keys(TOOLS).filter((k) => tools.includes(k)), count = (k: string) => Math.min(TOOLS[k].need, steps[k]?.length ?? 0);
	const by: Points = {
		read: seen.size * PRICE.read,
		quiz: [...quiz.values()].reduce((a, x) => a + Math.round(x * PRICE.quiz), 0),
		again: Math.min(AGAIN_CAP, again * PRICE.again),
		trainer: best * PRICE.trainer,
		game: Math.min(GAME_CAP, clean * PRICE.game),
		tools: live.reduce((a, k) => a + count(k) * PRICE.tool, 0),
		daily: Math.min(DAILY_CAP, ask.days + ask.right),
	};
	const points = Object.values(by).reduce((a, b) => a + b, 0);
	const stamp = (id: string, name: string, have: number, need: number, how: string, when = today): Stamp => {
		const ok = need > 0 && have >= need, date = had[id] ?? (ok ? when || today : null);
		return { id, name, have, need, how, date, fresh: had[id] && !ok ? need - have : 0 };
	};
	const own = log.filter((g) => g.mode === 'own' && !g.daily), alive = own.find((g) => g.n >= TOTAL && g.final > 5000);
	const neat = log.find((g) => g.n >= 10 && g.clean >= g.n * 0.9), top = Math.max(0, ...own.map((g) => g.n));
	const stamps = [
		...sections.map((s) => { const list = articles.filter((a) => a.section === s.id); return stamp(s.id, s.name, list.filter(done).length, list.length, 'Викторины всех статей раздела без ошибок. Пересдавать можно.'); }).filter((s) => s.need > 0 || s.date),
		stamp('trainer', 'Тренажёр', best, TRAINER_PASS, `${TRAINER_PASS} верных ответов из 10 за раунд.`),
		// Выжить можно только на последней сделке, поэтому без штампа счётчик не доходит до конца
		stamp('survive', 'Выживание', alive ? TOTAL : Math.min(top, TOTAL - 1), TOTAL, `Партия «Выживания» из ${TOTAL} сделок, счёт цел.`, alive?.d),
		stamp('neat', 'Чистая партия', neat ? 1 : 0, 1, 'Партия от 10 сделок, где 9 из 10 без ошибок. Прибыль не важна.', neat?.d),
		...live.map((k) => stamp(k, TOOLS[k].name, count(k), TOOLS[k].need, TOOLS[k].how)),
		...(tools.includes(QUESTION) ? [stamp(QUESTION, 'Вопрос дня', Math.min(RIGHT, ask.right), RIGHT, `Ответь верно на ${RIGHT} вопросов дня. Считаются ответы в свой день, подряд необязательно.`)] : []),
		stamp('memory', 'Память', Math.min(REPEATS, again), REPEATS, `Повтори ${REPEATS} викторин без ошибок, когда после прошлого раза прошло две недели.`),
	];
	// Штампы разделов: и сегодняшние, и полученные раньше
	const got = new Set([...Object.keys(had), ...stamps.filter((s) => s.date).map((s) => s.id)]), parts = [...got].filter((id) => !FIXED.has(id)).length;
	const fits = (l: Level) => points >= l.from && parts >= l.sections && l.stamps.every((id) => got.has(id));
	let level = LEVELS[0]; for (const l of LEVELS) if (fits(l)) level = l; else break;
	const next = LEVELS[level.n] ?? null;
	const needs: Need[] = next ? [
		{ text: `${next.from} очков`, ok: points >= next.from },
		...(next.sections ? [{ text: `Штампы разделов: ${Math.min(parts, next.sections)} из ${next.sections}`, ok: parts >= next.sections, stamp: 'section' }] : []),
		...next.stamps.map((id) => ({ text: `Штамп «${stamps.find((s) => s.id === id)!.name}»`, ok: got.has(id), stamp: id })),
	] : [];
	return { points, by, level, next, part: next ? Math.min(1, (points - level.from) / (next.from - level.from)) : 1, needs, stamps, counts: { articles: seen.size, perfect: [...quiz.values()].filter((x) => x === 1).length, best, clean, games: log.length, again } };
}

/** Что запомнить: полученный штамп остаётся, даже если в разделе вышла новая статья. */
export function keep(s: Saved, p: Passport, today: string): Saved {
	const days = Object.fromEntries(Object.entries({ ...s.days, [today]: p.points }).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-60));
	return { name: s.name, since: s.since || today, stamps: { ...Object.fromEntries(p.stamps.filter((x) => x.date).map((x) => [x.id, x.date!])), ...s.stamps }, days, level: p.level.n };
}

/** График прогресса: свеча на каждый день, когда очков стало больше. */
export function candles(days: Record<string, number>, max = 14): { d: string; from: number; to: number }[] {
	let was = 0; const out: { d: string; from: number; to: number }[] = [];
	for (const [d, n] of Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1))) if (n > was) { out.push({ d, from: was, to: n }); was = n; }
	return out.slice(-max);
}

export interface Step { href: string; title: string; note: string; gain: number }
export interface Plan { route: string[]; /** Тема каждой ситуации тренажёра и что по ней прочитать. */ topics: Record<string, { name: string; id: string }> }
/** План: первый шаг ведёт к следующему уровню, остальные чинят слабые места. */
export function steps(store: Store, p: Passport, articles: Article[], { route, topics }: Plan, today: string): Step[] {
	const { seen, done, quiz } = progress(store), me = saved(store), rev = reviews(store), order = [...route.flatMap((id) => articles.filter((a) => a.id === id)), ...articles], out: Step[] = [];
	const add = (s: Step) => { if (!out.some((x) => x.href.split('#')[0] === s.href.split('#')[0])) out.push(s); };
	const read = (a: Article | undefined, note: string) => { if (a) add({ href: `/${a.id}/${seen.has(a.id) ? '#quiz' : ''}`, title: a.title, note, gain: (seen.has(a.id) ? 0 : PRICE.read) + (a.quiz ? PRICE.quiz - Math.round((quiz.get(a.id) ?? 0) * PRICE.quiz) : 0) }); };
	const st = (id: string) => p.stamps.find((s) => s.id === id);
	const special = (id: string, note = '') => {
		const s = st(id); if (!s || s.date) return;
		if (id === 'trainer') add({ href: '/tools/trainer/', title: 'Тренажёр для новичка', note: note || (p.counts.best ? `Лучший раунд ${p.counts.best} из 10, для штампа нужно ${TRAINER_PASS}` : 'Десять ситуаций с разбором'), gain: (10 - p.counts.best) * PRICE.trainer });
		else if (id === 'survive' || id === 'neat') add({ href: '/game/', title: id === 'neat' ? 'Сыграй чистую партию' : `Выживи ${TOTAL} сделок`, note: note || s.how, gain: Math.min(id === 'neat' ? 10 : TOTAL, GAME_CAP - p.by.game) });
	};
	const near = p.stamps.filter((s) => !s.date && articles.some((a) => a.section === s.id)).sort((a, b) => a.need - a.have - (b.need - b.have) || b.have - a.have)[0];
	const inNear = (note: string) => { if (near) read(order.find((a) => a.section === near.id && !done(a)), note); };

	// 1. Очков уже хватает, держит условие. Иначе следующая статья
	const block = p.needs[0]?.ok ? p.needs.find((n) => !n.ok) : undefined;
	if (block?.stamp === 'section') inNear(`Очков на уровень «${p.next!.name}» хватает. Ближайший штамп: «${near?.name}»`);
	else if (block?.stamp) special(block.stamp, `Очков на уровень «${p.next!.name}» хватает, нужен этот штамп`);
	const first = order.find((a) => !done(a));
	if (first) read(first, seen.has(first.id) ? 'Осталась викторина без ошибок' : seen.size ? 'Дальше по маршруту' : 'Начни с этой статьи');
	if (st(QUESTION) && !answers(store)[today]) add({ href: `/tools/${QUESTION}/`, title: 'Вопрос дня', note: 'Одна ситуация с настоящего графика, завтра будет другая', gain: p.by.daily < DAILY_CAP ? 2 : 0 });
	// 2. Слабые места: тема, где чаще ошибался в тренажёре, и спешка в игре
	const miss = new Map<string, { name: string; id: string; n: number }>(), list = obj(readKey(store, 'pfx-trainer')).miss;
	for (const id of Array.isArray(list) ? list : []) { const t = topics[String(id)]; if (t) miss.set(t.id, { ...t, n: (miss.get(t.id)?.n ?? 0) + 1 }); }
	const weak = [...miss.values()].sort((a, b) => b.n - a.n)[0];
	if (weak) { const a = articles.find((x) => x.id === weak.id); if (a) add({ href: `/${a.id}/`, title: a.title, note: `В тренажёре ошибки в теме «${weak.name}»: ${weak.n}`, gain: seen.has(a.id) ? 0 : PRICE.read }); }
	const last = games(store).filter((g) => g.n >= 5).slice(-3), n = last.reduce((a, g) => a + g.n, 0), ok = last.reduce((a, g) => a + g.clean, 0);
	if (n && ok / n < 0.6) { if (st('mistake-cost')) add({ href: '/tools/mistake-cost/', title: 'Цена ошибки', note: `В последних партиях без ошибок ${ok} из ${n} сделок. Посмотри, во что это обходится`, gain: st('mistake-cost')!.date ? 0 : PRICE.tool }); else { const a = articles.find((x) => x.id === 'wiki/psychology/tilt-fomo'); if (a) add({ href: `/${a.id}/`, title: a.title, note: `В последних партиях без ошибок ${ok} из ${n} сделок`, gain: seen.has(a.id) ? 0 : PRICE.read }); } }
	// 3. Повторить самое давнее
	const old = articles.filter((a) => quiz.get(a.id) === 1).map((a) => ({ a, d: rev[a.id]?.d ?? me.since })).filter((x) => x.d && daysBetween(x.d, today) >= FORGET).sort((x, y) => (x.d < y.d ? -1 : 1))[0];
	if (old) add({ href: `/${old.a.id}/#quiz`, title: old.a.title, note: `Пора повторить: прошло ${daysBetween(old.d, today)} дн.`, gain: p.by.again < AGAIN_CAP ? PRICE.again : 0 });
	// 4. Практика и ближайший штамп
	if (near?.have) inNear(`До штампа «${near.name}» осталось статей: ${near.need - near.have}`);
	special('trainer'); if (st('trainer')?.date) { special('neat'); special('survive'); }
	return out.slice(0, 4);
}

/** Ключи, из которых складывается паспорт: их кладёт в файл «Сохранить копию». */
const COPY = ['pfx-quiz', READ, REVIEW, USED, 'pfx-trainer', 'pfx-survive-log', DAILY, KEY];
export const backup = (store: Store) => JSON.stringify({ passport: 1, data: Object.fromEntries(COPY.map((k) => [k, readKey(store, k)]).filter(([, v]) => v)) });
/** Соединяет копию с тем, что уже есть в браузере: берётся лучшее из двух. null, если файл не от паспорта. */
export function restore(store: Store, text: string): Record<string, unknown> | null {
	let file: Record<string, unknown>; try { file = obj(JSON.parse(text)); } catch { return null; }
	if (file.passport !== 1) return null;
	const data = obj(file.data), there: Store = { getItem: (k) => (k in data ? JSON.stringify(data[k]) : null) }, out: Record<string, unknown> = {};
	const both = <T>(f: (s: Store) => Record<string, T>, pick: (a: T, b: T) => T) => { const a = f(store), b = f(there); return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, k in a && k in b ? pick(a[k], b[k]) : (a[k] ?? b[k])])); };
	const early = (a: string, b: string) => (a && (!b || a < b) ? a : b);
	out['pfx-quiz'] = both((s) => Object.fromEntries(Object.entries(obj(readKey(s, 'pfx-quiz'))).filter(([id, x]) => ART.test(id) && Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0) && x[1] > 0)) as Record<string, [number, number]>, (a, b) => (a[0] / a[1] >= b[0] / b[1] ? a : b));
	out[READ] = both((s) => Object.fromEntries(Object.entries(obj(readKey(s, READ))).filter(([id, d]) => ART.test(id) && typeof d === 'string' && DAY.test(d))) as Record<string, string>, early);
	out[REVIEW] = both(reviews, (a, b) => ({ d: a.d > b.d ? a.d : b.d, n: Math.max(a.n, b.n) }));
	out[USED] = both(used, (a, b) => [...new Set([...a, ...b])]);
	const t = [store, there].map((s) => obj(readKey(s, 'pfx-trainer'))), int = (v: unknown) => (Number.isInteger(v) ? Math.max(0, v as number) : 0);
	out['pfx-trainer'] = { miss: [...new Set(t.flatMap((x) => (Array.isArray(x.miss) ? x.miss : [])).filter((x) => typeof x === 'string'))].slice(0, 100), best: Math.min(10, Math.max(int(t[0].best), int(t[1].best))), rounds: Math.max(int(t[0].rounds), int(t[1].rounds)) };
	const logs = [store, there].flatMap((s) => { const l = readKey(s, 'pfx-survive-log'); return Array.isArray(l) ? l.filter((x) => x && Array.isArray(x.r) && x.r.every((r: unknown) => typeof r === 'number') && typeof x.d === 'string' && DAY.test(x.d) && typeof x.pair === 'string') : []; });
	out['pfx-survive-log'] = [...new Map(logs.map((x) => [JSON.stringify([x.d, x.pair, x.mode, x.final, x.r]), x])).values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).slice(-100);
	// Ответ в свой день важнее позднего, а первый ответ важнее второго
	out[DAILY] = both(answers, (a, b) => (b[2] > a[2] ? b : a));
	const a = saved(store), b = saved(there);
	out[KEY] = { name: a.name || b.name, since: early(a.since, b.since), stamps: both((s) => saved(s).stamps, early), days: both((s) => saved(s).days, Math.max), level: Math.max(a.level, b.level) } satisfies Saved;
	return out;
}

const LAT: Record<string, string> = { а: 'A', б: 'B', в: 'V', г: 'G', ґ: 'G', д: 'D', е: 'E', ё: 'E', є: 'IE', ж: 'ZH', з: 'Z', и: 'I', і: 'I', ї: 'I', й: 'I', к: 'K', л: 'L', м: 'M', н: 'N', о: 'O', п: 'P', р: 'R', с: 'S', т: 'T', у: 'U', ф: 'F', х: 'KH', ц: 'TS', ч: 'CH', ш: 'SH', щ: 'SHCH', ъ: 'IE', ы: 'Y', ь: '', э: 'E', ю: 'IU', я: 'IA' };
/** Две машиночитаемые строки, как в настоящем паспорте: имя, уровень, очки, статьи, сделки без ошибок и дата выдачи. */
export function mrz(name: string, p: Passport, since: string, width = 30): [string, string] {
	const latin = [...name.toLowerCase()].map((c) => LAT[c] ?? c).join('').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '<').replace(/^<|<$/g, '');
	const fit = (s: string) => s.slice(0, width).padEnd(width, '<');
	const num = (n: number, w: number) => String(n).padStart(w, '0');
	return [fit(`P<PFX${latin || 'TRADER'}`), fit(`L${p.level.n}<${num(p.points, 4)}<A${num(p.counts.articles, 3)}<S${num(p.counts.clean, 3)}<${since.slice(2).replaceAll('-', '')}`)];
}
