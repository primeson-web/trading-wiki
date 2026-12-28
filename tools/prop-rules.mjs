// Правила и цены проп-фирм: какие бывают, как сверяются и что из них публикуется.
// Без ввода-вывода: используют CLI (prop-watch.mjs), сайт и тесты.
// Цифры вносит человек, который видел страницу фирмы: условия большинства фирм запрещают сбор роботами.

/** kind: pcts (этапы, %), pct (0 = правила нет), int, choice, text, money. */
export const RULES = {
	target: { label: 'Цель по прибыли', kind: 'pcts', hint: 'Сколько нужно заработать, чтобы пройти этап.' },
	daily: { label: 'Лимит убытка за день', kind: 'pct', hint: 'Обычно его нарушение закрывает счёт, даже если общий лимит ещё далеко.' },
	dailyBase: {
		label: 'От чего считают день', kind: 'choice',
		options: { balance: 'от баланса на начало дня', higher: 'от баланса или средств, что больше', initial: 'от стартового счёта' },
	},
	max: { label: 'Общий лимит убытка', kind: 'pct', hint: 'Ниже этой черты счёт закрывают навсегда.' },
	maxType: {
		label: 'Как ведёт себя общий лимит', kind: 'choice',
		options: { static: 'стоит на месте', 'trail-eod': 'поднимается за прибылью в конце дня', 'trail-live': 'поднимается за прибылью сразу' },
	},
	days: { label: 'Минимум торговых дней', kind: 'int', hint: 'Раньше пройти нельзя, даже если цель уже взята.' },
	bestDay: { label: 'Лучший день', kind: 'pct', prefix: 'не больше ', suffix: ' всей прибыли', hint: 'Нельзя сделать почти всю прибыль за один удачный день.' },
	news: { label: 'Торговля на новостях', kind: 'text' },
	weekend: { label: 'Сделки через выходные', kind: 'text' },
	split: { label: 'Твоя доля прибыли', kind: 'text' },
	payout: { label: 'Когда первая выплата', kind: 'text' },
};

const PRICE = /^price-([1-9]\d{2,6})$/;
/** Размер счёта для правила вида price-10000, иначе null. */
export const priceSize = (id) => (PRICE.test(id) ? Number(id.match(PRICE)[1]) : null);

export const number = (n) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
export const money = (n, currency = 'USD') => `${number(n)}\u00a0${currency === 'EUR' ? '€' : '$'}`;

export function describe(id) {
	const size = priceSize(id);
	const rule = size ? { label: `Цена за счёт ${money(size)}`, kind: 'money' } : RULES[id];
	if (!rule) throw new Error(`Неизвестное правило ${id}`);
	return rule;
}

export function format(id, value, currency) {
	const r = describe(id);
	switch (r.kind) {
		case 'pcts': return value.length ? value.map((v) => `${number(v)}%`).join(', затем ') : 'нет';
		case 'pct': return value === 0 ? 'нет' : `${r.prefix ?? ''}${number(value)}%${r.suffix ?? ''}`;
		case 'int': return value === 0 ? 'нет' : String(value);
		case 'choice': return r.options[value];
		case 'money': return money(value, currency);
		default: return value;
	}
}

/** Разбирает то, что человек вписал. Процент можно писать как «3,5», этапы через «/»: «8/5». */
export function parse(id, input) {
	const r = describe(id);
	const s = input.trim().replace(/\s+/g, ' ');
	if (!s) throw new Error('Пустое значение');
	const none = /^(нет|0)$/i.test(s);
	const num = (t) => {
		const m = t.trim().replace(/[%$€\s\u00a0]/g, '').replace(',', '.');
		if (!/^\d+(\.\d+)?$/.test(m)) throw new Error(`Не число: ${t}`);
		return Number(m);
	};
	let value;
	if (r.kind === 'pcts') value = none ? [] : s.split('/').map(num);
	else if (r.kind === 'pct' || r.kind === 'int') value = none ? 0 : num(s);
	else if (r.kind === 'money') value = num(s);
	else value = s;
	const error = check(id, value);
	if (error) throw new Error(error);
	return value;
}

/** Текст ошибки или null. */
export function check(id, value) {
	const r = describe(id);
	const pct = (v) => typeof v === 'number' && v > 0 && v <= 100;
	switch (r.kind) {
		case 'pcts': return Array.isArray(value) && value.length <= 3 && value.every(pct) ? null : 'Нужны проценты этапов, например 8/5';
		case 'pct': return value === 0 || pct(value) ? null : 'Нужен процент от 0 до 100';
		case 'int': return Number.isInteger(value) && value >= 0 && value <= 365 ? null : 'Нужно целое число дней';
		case 'choice': return Object.hasOwn(r.options, value) ? null : `Варианты: ${Object.entries(r.options).map(([k, t]) => `${k} (${t})`).join(', ')}`;
		case 'money': return typeof value === 'number' && value > 0 ? null : 'Нужна цена больше нуля';
		default: return typeof value === 'string' && value.trim() ? null : 'Нужен текст';
	}
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s) => DATE.test(s ?? '') && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function find(data, firmId, programId, ruleId) {
	const firm = data.firms.find((f) => f.id === firmId);
	const program = firm?.programs.find((p) => p.id === programId);
	if (!program) throw new Error(`Нет программы ${firmId}/${programId}`);
	let rule = program.rules.find((r) => r.id === ruleId);
	if (!rule && priceSize(ruleId)) {
		rule = { id: ruleId, value: null, confirmedAt: null };
		program.rules.push(rule);
	}
	if (!rule) throw new Error(`Нет правила ${firmId}/${programId}/${ruleId}`);
	return { firm, program, rule };
}

const sourceOf = (program, ruleId) => (priceSize(ruleId) && program.priceSource) || program.source;

/**
 * Записывает результат сверки одного правила. Меняет data, возвращает изменение или null.
 * Первая сверка черновика изменением не считается: сравнивать ещё не с чем.
 */
export function confirm(data, ref, value, today, { effective = null, affects = null } = {}) {
	const error = check(ref[2], value);
	if (error) throw new Error(error);
	if (!isDate(today)) throw new Error(`Плохая дата сверки: ${today}`);
	if (effective !== null && !isDate(effective)) throw new Error(`Плохая дата вступления: ${effective}`);
	const { firm, program, rule } = find(data, ...ref);

	const prev = rule.value;
	const wasConfirmed = rule.confirmedAt;
	rule.value = value;
	rule.confirmedAt = today;
	if (!wasConfirmed || same(prev, value)) return null;

	const base = `${today}-${ref.join('-')}`;
	let id = base;
	for (let n = 2; data.changes.some((c) => c.id === id); n++) id = `${base}-${n}`;
	const change = {
		id,
		firm: firm.id,
		program: program.id,
		ruleId: rule.id,
		from: prev,
		to: value,
		previousCheck: wasConfirmed,
		foundAt: today,
		effective,
		affects,
		source: sourceOf(program, rule.id),
		retracted: null,
	};
	data.changes.unshift(change);
	return change;
}

/**
 * Ошибочное изменение не удаляется, а помечается: кто его уже видел, должен увидеть и поправку.
 * Правило возвращается к прошлому сверенному значению, если после ошибки не было новых изменений.
 */
export function retract(data, changeId, reason, today) {
	const change = data.changes.find((c) => c.id === changeId);
	if (!change) throw new Error(`Нет изменения ${changeId}`);
	if (change.retracted) throw new Error(`${changeId} уже отозвано`);
	if (!reason?.trim()) throw new Error('Нужна причина');
	const sameRule = (c) => c.firm === change.firm && c.program === change.program && c.ruleId === change.ruleId;
	const latest = data.changes.find((c) => sameRule(c) && !c.retracted);
	if (latest === change) {
		const { rule } = find(data, change.firm, change.program, change.ruleId);
		rule.value = change.from;
		rule.confirmedAt = change.previousCheck;
	}
	change.retracted = { at: today, reason: reason.trim() };
	return change;
}

/** Самая старая дата среди сверенных правил и цен фирмы. null, если не сверено ничего. */
export function oldestCheck(firm) {
	return firm.programs.flatMap((p) => p.rules.map((r) => r.confirmedAt)).filter(Boolean).sort()[0] ?? null;
}

/** Объявлено, но ещё не действует на день сверки: { date, was }. Иначе новое значение выглядело бы уже действующим. */
function upcoming(data, firm, program, rule) {
	const c = data.changes.find((x) => x.firm === firm.id && x.program === program.id && x.ruleId === rule.id && !x.retracted);
	return c?.effective && c.effective > rule.confirmedAt ? { date: c.effective, was: format(rule.id, c.from, program.currency) } : null;
}

/** Данные для сайта и бота: только то, что сверил человек, сразу с готовым текстом. */
export function publicFeed(data) {
	const firms = data.firms.map((f) => ({
		id: f.id,
		name: f.name,
		oldestCheck: oldestCheck(f),
		programs: f.programs
			.map((p) => ({
				...p,
				rules: p.rules.filter((r) => r.confirmedAt).map((r) => ({
					...r, label: describe(r.id).label, text: format(r.id, r.value, p.currency), source: sourceOf(p, r.id),
					upcoming: upcoming(data, f, p, r),
				})),
			}))
			.filter((p) => p.rules.length > 0),
	}));
	const changes = data.changes.map((c) => {
		const { firm, program } = find(data, c.firm, c.program, c.ruleId);
		return {
			...c, firmName: firm.name, programName: program.name, label: describe(c.ruleId).label,
			fromText: format(c.ruleId, c.from, program.currency), toText: format(c.ruleId, c.to, program.currency),
		};
	});
	return { firms: firms.filter((f) => f.programs.length > 0), pending: firms.filter((f) => f.programs.length === 0).map((f) => f.name), changes };
}

export function validate(data) {
	const errors = [];
	const unique = (items, where) => {
		const seen = new Set();
		for (const { id } of items) {
			if (!/^[A-Za-z0-9-]+$/.test(id ?? '')) errors.push(`${where}: плохой id "${id}"`);
			if (seen.has(id)) errors.push(`${where}: повтор id "${id}"`);
			seen.add(id);
		}
	};
	const https = (url, where) => {
		if (!URL.canParse(url ?? '') || new URL(url).protocol !== 'https:') errors.push(`${where}: нужна ссылка https на источник`);
	};
	unique(data.firms, 'firms');
	unique(data.changes, 'changes');
	for (const f of data.firms) {
		unique(f.programs, f.id);
		for (const p of f.programs) {
			const where = `${f.id}/${p.id}`;
			unique(p.rules, where);
			https(p.source, where);
			if (p.priceSource !== null) https(p.priceSource, `${where}, цены`);
			if (!['USD', 'EUR'].includes(p.currency)) errors.push(`${where}: валюта USD или EUR`);
			for (const r of p.rules) {
				if (!RULES[r.id] && !priceSize(r.id)) { errors.push(`${where}/${r.id}: неизвестное правило`); continue; }
				if (r.value === null ? r.confirmedAt !== null : check(r.id, r.value)) errors.push(`${where}/${r.id}: ${r.value === null ? 'сверено без значения' : check(r.id, r.value)}`);
				if (r.confirmedAt !== null && !isDate(r.confirmedAt)) errors.push(`${where}/${r.id}: плохая дата сверки`);
			}
		}
	}
	for (const c of data.changes) {
		const program = data.firms.find((f) => f.id === c.firm)?.programs.find((p) => p.id === c.program);
		if (!program?.rules.some((r) => r.id === c.ruleId)) { errors.push(`${c.id}: нет такого правила`); continue; }
		https(c.source, c.id);
		if (!isDate(c.foundAt)) errors.push(`${c.id}: нет даты обнаружения`);
		if (c.effective !== null && !isDate(c.effective)) errors.push(`${c.id}: плохая дата вступления`);
		if (check(c.ruleId, c.from) || check(c.ruleId, c.to)) errors.push(`${c.id}: плохое старое или новое значение`);
	}
	return errors;
}
