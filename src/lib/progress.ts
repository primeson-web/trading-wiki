// Прогресс чтения: лучшие результаты викторин и дочитанные статьи. Хранится только в браузере читателя.
import { READ } from './passport.ts';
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

export function saveQuiz(id: string, right: number, total: number) {
	const d = quizDone();
	if (d[id]?.[1] === total && d[id][0] >= right) return;
	d[id] = [right, total];
	try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* без сохранения */ }
	dispatchEvent(new Event(CHANGED));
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
