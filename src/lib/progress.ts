// Прогресс чтения: лучшие результаты викторин и дочитанные статьи. Хранится только в браузере читателя.
import { READ, REVIEW, reviewed, reviews, saved, USED, used } from './passport.ts';
import { answers, KEY as DAILY, type Answer } from './question.ts';
const KEY = 'pfx-quiz';
/** Событие на window: прогресс изменился. Его слушает паспорт (src/components/PassportStrip.astro). */
export const CHANGED = 'pfx-progress';
export type Done = Record<string, [right: number, total: number]>;

export function quizDone(): Done {
	try {
		const d = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
		return Object.fromEntries(Object.entries(d).filter(([, x]) => Array.isArray(x) && x.every(Number.isInteger))) as Done;
	} catch {
		return {};
	}
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function saveQuiz(id: string, right: number, total: number) {
	if (right === total) {
		// Без даты прошлого раза отсчёт идёт от выдачи паспорта, но только если викторина уже была пройдена
		const old = quizDone()[id], r = reviews(localStorage);
		r[id] = reviewed(r[id], today(), old && old[0] === old[1] ? saved(localStorage).since : '');
		try { localStorage.setItem(REVIEW, JSON.stringify(r)); } catch { /* без сохранения */ }
	}
	saveBest(id, right, total);
	dispatchEvent(new Event(CHANGED));
}
function saveBest(id: string, right: number, total: number) {
	const d = quizDone();
	if (d[id]?.[1] === total && d[id][0] >= right) return;
	d[id] = [right, total];
	try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* без сохранения */ }
}

/** Статья дочитана до конца. */
export function saveRead(id: string, day: string) {
	try {
		const d = JSON.parse(localStorage.getItem(READ) ?? '{}') ?? {};
		if (id in d) return;
		d[id] = day;
		localStorage.setItem(READ, JSON.stringify(d));
	} catch { return; /* без сохранения */ }
	dispatchEvent(new Event(CHANGED));
}

/** Шаг в инструменте. Инструмент сообщает о нём событием: dispatchEvent(new CustomEvent('pfx-use', { detail: { tool: 'market-map', step: 'cpi' } })). */
export function saveUse(detail: unknown) {
	const { tool, step } = (detail ?? {}) as { tool?: unknown; step?: unknown };
	if (typeof tool !== 'string' || typeof step !== 'string') return;
	try {
		const d: Record<string, string[]> = { [tool]: [], ...used(localStorage) };
		if (d[tool].includes(step)) return;
		d[tool].push(step);
		localStorage.setItem(USED, JSON.stringify(d));
	} catch { return; /* без сохранения */ }
	dispatchEvent(new Event(CHANGED));
}

/** Ответ на вопрос дня. Засчитывается первый, второй раз не перезаписать. */
export function saveAnswer(day: string, a: Answer) {
	try {
		const d = answers(localStorage);
		if (d[day]) return;
		localStorage.setItem(DAILY, JSON.stringify({ ...d, [day]: a }));
	} catch { return; /* без сохранения */ }
	dispatchEvent(new Event(CHANGED));
}

/** Отмечает в списке статей пройденные викторины. Возвращает, сколько пройдено и первую непройденную ссылку. */
export function markRoute(links: HTMLAnchorElement[]) {
	const d = quizDone();
	let count = 0, next: HTMLAnchorElement | null = null;
	for (const a of links) {
		const id = a.pathname.match(/(wiki\/[^/]+\/[^/]+)/)?.[1] ?? '';
		if (id in d) { a.dataset.done = `${d[id][0]}/${d[id][1]}`; count++; } else next ??= a;
	}
	return { count, next };
}
