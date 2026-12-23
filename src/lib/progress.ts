// Прогресс чтения: лучшие результаты викторин. Хранится только в браузере читателя.
const KEY = 'pfx-quiz';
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
