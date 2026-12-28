// Паспорт трейдера: статьи, викторины, тренажёр и игра складываются в очки, уровень и штампы.
// Чистые функции, без DOM. Проверка: tests/passport.test.ts. Всё хранится только в браузере читателя.
import { TOTAL } from './survive.ts';

type Store = Pick<Storage, 'getItem'>;
/** quiz: сколько вопросов в викторине, 0 если её нет. */
export interface Article { id: string; title: string; section: string; quiz: number }
export interface Section { id: string; name: string }
export interface Level { n: number; name: string; from: number }
/** need и have: сколько нужно и сколько есть. fresh: сколько статей раздела вышло уже после штампа. */
export interface Stamp { id: string; name: string; have: number; need: number; date: string | null; how: string; fresh: number }
export interface Points { read: number; quiz: number; trainer: number; game: number }
export interface Counts { articles: number; perfect: number; best: number; clean: number; games: number }
export interface Saved { name: string; since: string; stamps: Record<string, string> }
export interface Passport { points: number; by: Points; counts: Counts; level: Level; next: Level | null; /** Доля пути до следующего уровня, 0..1 */ part: number; stamps: Stamp[] }

export const KEY = 'pfx-passport', READ = 'pfx-read';
/** Пороги в очках, а не в доле сайта: новые статьи не понижают уровень. */
export const LEVELS: Level[] = ([['Наблюдатель', 0], ['Ученик', 40], ['Практикант', 150], ['Знаток', 320], ['Аналитик', 540], ['Трейдер без сказок', 800]] as const).map(([name, from], i) => ({ n: i + 1, name, from }));
/** Очки: статья до конца, вся викторина без ошибок, каждый верный ответ лучшего раунда тренажёра, сделка в игре без ошибок. */
export const PRICE = { read: 5, quiz: 10, trainer: 5, game: 1 };
export const GAME_CAP = 300;
export const TRAINER_PASS = 8;
const DAY = /^\d{4}-\d\d-\d\d$/, ART = /^wiki\/[^/]+\/[^/]+$/;

const read = (store: Store, key: string): any => { try { return JSON.parse(store.getItem(key) ?? 'null'); } catch { return null; } };
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const cleanName = (s: unknown) => (typeof s === 'string' ? s.replace(/[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trimStart().slice(0, 24) : '');

export function saved(store: Store): Saved {
	const s = obj(read(store, KEY));
	return { name: cleanName(s.name).trim(), since: typeof s.since === 'string' && DAY.test(s.since) ? s.since : '', stamps: Object.fromEntries(Object.entries(obj(s.stamps)).filter(([, d]) => typeof d === 'string' && DAY.test(d))) as Record<string, string> };
}

interface Game { d: string; daily: boolean; mode: string; final: number; clean: number; n: number }
function games(store: Store): Game[] {
	const log = read(store, 'pfx-survive-log');
	return (Array.isArray(log) ? log : []).filter((x) => x && Array.isArray(x.r)).map((x) => {
		const n = Math.min(TOTAL, x.r.length);
		return { d: DAY.test(x.d) ? x.d : '', daily: !!x.daily, mode: String(x.mode), final: +x.final || 0, n, clean: Math.max(0, Math.min(n, Math.floor(+x.clean) || 0)) };
	});
}
/** Лучшие результаты викторин: доля верных ответов. */
function quizzes(store: Store): Map<string, number> {
	const out = new Map<string, number>();
	for (const [id, x] of Object.entries(obj(read(store, 'pfx-quiz')))) if (ART.test(id) && Array.isArray(x) && x[1] > 0 && x[0] >= 0) out.set(id, Math.min(1, x[0] / x[1]));
	return out;
}

/** Статью закрывает викторина без ошибок. Если викторины нет, хватает чтения. */
export function progress(store: Store) {
	const quiz = quizzes(store), seen = new Set([...Object.keys(obj(read(store, READ))).filter((id) => ART.test(id)), ...quiz.keys()]);
	return { quiz, seen, done: (a: Article) => (a.quiz ? quiz.get(a.id) === 1 : seen.has(a.id)) };
}

/** Штампы разделов считаются для переданных статей: на странице статьи хватает её раздела. */
export function passport(store: Store, articles: Article[], sections: Section[], today: string): Passport {
	const { quiz, seen, done } = progress(store), had = saved(store).stamps, log = games(store), t = obj(read(store, 'pfx-trainer'));
	const best = Math.max(0, Math.min(10, Math.floor(+(t.best as number)) || 0)), clean = log.reduce((a, g) => a + g.clean, 0);
	const by: Points = {
		read: seen.size * PRICE.read,
		quiz: [...quiz.values()].reduce((a, x) => a + Math.round(x * PRICE.quiz), 0),
		trainer: best * PRICE.trainer,
		game: Math.min(GAME_CAP, clean * PRICE.game),
	};
	const points = by.read + by.quiz + by.trainer + by.game;
	const level = LEVELS.findLast((l) => points >= l.from)!, next = LEVELS[level.n] ?? null;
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
	];
	return { points, by, level, next, part: next ? (points - level.from) / (next.from - level.from) : 1, stamps, counts: { articles: seen.size, perfect: [...quiz.values()].filter((x) => x === 1).length, best, clean, games: log.length } };
}

/** Что запомнить: полученный штамп остаётся, даже если в разделе вышла новая статья. */
export const keep = (s: Saved, p: Passport, today: string): Saved => ({ name: s.name, since: s.since || today, stamps: { ...Object.fromEntries(p.stamps.filter((x) => x.date).map((x) => [x.id, x.date!])), ...s.stamps } });

export interface Step { href: string; title: string; note: string }
/** Ближайшие шаги: статья, раздел, до штампа которого меньше всего, и практика. */
export function steps(store: Store, p: Passport, articles: Article[], route: string[]): Step[] {
	const { seen, done } = progress(store), order = [...route.flatMap((id) => articles.filter((a) => a.id === id)), ...articles], out: Step[] = [];
	const go = (a: Article, note: string) => { if (!out.some((s) => s.title === a.title)) out.push({ href: `/${a.id}/${seen.has(a.id) ? '#quiz' : ''}`, title: a.title, note }); };
	const first = order.find((a) => !done(a));
	if (first) go(first, seen.has(first.id) ? 'Осталась викторина без ошибок' : 'Следующая статья');
	const near = p.stamps.filter((s) => !s.date && s.have > 0 && articles.some((a) => a.section === s.id)).sort((a, b) => a.need - a.have - (b.need - b.have))[0];
	const left = near && articles.find((a) => a.section === near.id && !done(a) && a !== first);
	if (left) go(left, `До штампа «${near.name}» осталось статей: ${near.need - near.have}`);
	const st = (id: string) => p.stamps.find((s) => s.id === id)!;
	if (!st('trainer').date) out.push({ href: '/tools/trainer/', title: 'Тренажёр для новичка', note: p.counts.best ? `Лучший раунд ${p.counts.best} из 10, для штампа нужно ${TRAINER_PASS}` : 'Десять ситуаций с разбором' });
	else if (!st('survive').date) out.push({ href: '/game/', title: `Выживи ${TOTAL} сделок`, note: 'Штамп за целый счёт в конце партии' });
	else if (!st('neat').date) out.push({ href: '/game/', title: 'Сыграй чистую партию', note: 'От 10 сделок, 9 из 10 без ошибок' });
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
