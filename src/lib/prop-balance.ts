// Честный проп-баланс: записи о тратах и выплатах. Суммы хранятся в центах, чтобы не копить ошибки округления.

export const KINDS = {
	challenge: { label: 'Покупка челленджа', sign: -1 },
	reset: { label: 'Сброс или повтор', sign: -1 },
	other: { label: 'Другой расход', sign: -1 },
	payout: { label: 'Выплата', sign: 1 },
	refund: { label: 'Возврат взноса', sign: 1 },
} as const;
export type Kind = keyof typeof KINDS;

export interface Entry {
	id: string;
	date: string; // ГГГГ-ММ-ДД
	firm: string;
	kind: Kind;
	cents: number; // всегда > 0
}

const MAX_CENTS = 1e11;

export function isDate(s: unknown): s is string {
	if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
}

// Проверка записи из внешнего источника (localStorage, CSV). Лишние поля отбрасываются.
export function clean(x: any): Entry | null {
	if (!x || !isDate(x.date) || !Object.hasOwn(KINDS, x.kind)) return null;
	if (!Number.isInteger(x.cents) || x.cents <= 0 || x.cents > MAX_CENTS) return null;
	return { id: String(x.id || crypto.randomUUID()), date: x.date, firm: String(x.firm ?? '').trim().slice(0, 60) || 'Без названия', kind: x.kind, cents: x.cents };
}

export function parseCents(s: string): number | null {
	const t = s.replace(/[\s$€]/g, '').replace(',', '.');
	if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
	const c = Math.round(parseFloat(t) * 100);
	return c > 0 && c <= MAX_CENTS ? c : null;
}

export const signed = (e: Entry) => KINDS[e.kind].sign * e.cents;
export const byDate = (a: Entry, b: Entry) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

export function summary(entries: Entry[]) {
	let spent = 0, received = 0, tries = 0, payouts = 0, worst = 0, sum = 0;
	const firms = new Map<string, { firm: string; spent: number; received: number; tries: number }>();
	const curve: { date: string; sum: number }[] = [];
	for (const e of [...entries].sort(byDate)) {
		const key = e.firm.toLocaleLowerCase('ru');
		const f = firms.get(key) ?? { firm: e.firm, spent: 0, received: 0, tries: 0 };
		firms.set(key, f);
		if (KINDS[e.kind].sign < 0) { spent += e.cents; f.spent += e.cents; } else { received += e.cents; f.received += e.cents; }
		if (e.kind === 'challenge' || e.kind === 'reset') { tries++; f.tries++; }
		if (e.kind === 'payout') payouts++;
		sum += signed(e);
		worst = Math.min(worst, sum);
		if (curve.at(-1)?.date === e.date) curve.at(-1)!.sum = sum;
		else curve.push({ date: e.date, sum });
	}
	return {
		spent, received, net: received - spent, tries, payouts, worst, curve,
		perDollar: spent ? received / spent : null, // сколько вернулось с каждого потраченного доллара
		firms: [...firms.values()].sort((a, b) => (a.received - a.spent) - (b.received - b.spent)),
	};
}

const HEAD = ['date', 'firm', 'type', 'amount'];

export function toCsv(entries: Entry[]): string {
	const cell = (s: string) => {
		const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // чтобы таблица не приняла название за формулу
		return /[",;\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
	};
	return [HEAD, ...[...entries].sort(byDate).map((e) => [e.date, e.firm, e.kind, (e.cents / 100).toFixed(2)])]
		.map((r) => r.map(cell).join(',')).join('\r\n');
}

function rows(text: string, sep: string): string[][] {
	const out: string[][] = [];
	let row: string[] = [], cur = '', quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c;
		} else if (c === '"') quoted = true;
		else if (c === sep) { row.push(cur); cur = ''; }
		else if (c === '\n') { row.push(cur); out.push(row); row = []; cur = ''; }
		else if (c !== '\r') cur += c;
	}
	if (cur || row.length) { row.push(cur); out.push(row); }
	return out.filter((r) => r.some((x) => x.trim()));
}

// Читает CSV, который сохранил этот же инструмент (Excel может поменять запятые на «;»).
export function fromCsv(text: string): { entries: Entry[]; skipped: number } | null {
	const body = text.replace(/^\uFEFF/, '');
	const first = body.split(/\r?\n/, 1)[0];
	const all = rows(body, first.includes(';') ? ';' : ',');
	const head = (all.shift() ?? []).map((h) => h.trim().toLowerCase());
	const at = HEAD.map((h) => head.indexOf(h));
	if (at.includes(-1)) return null;
	const entries: Entry[] = [];
	let skipped = 0;
	for (const r of all) {
		const [date, firm, kind, amount] = at.map((i) => (r[i] ?? '').trim());
		const e = clean({ date, firm: firm.replace(/^'(?=[=+\-@])/, ''), kind, cents: parseCents(amount) });
		if (e) entries.push(e); else skipped++;
	}
	return { entries, skipped };
}
