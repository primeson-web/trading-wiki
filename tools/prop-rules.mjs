// Логика сторожа правил проп-фирм без ввода-вывода. Используют CLI (prop-watch.mjs), сайт и тесты.
// Правила вносит человек, который открыл страницу фирмы: условия большинства фирм запрещают сбор роботами.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s) => DATE.test(s ?? '') && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

const norm = (s) => s.trim().replace(/\s+/g, ' ');

export function find(data, firmId, programId, ruleId) {
	const firm = data.firms.find((f) => f.id === firmId);
	const program = firm?.programs.find((p) => p.id === programId);
	const rule = program?.rules.find((r) => r.id === ruleId);
	if (!rule) throw new Error(`Нет правила ${firmId}/${programId}/${ruleId}`);
	return { firm, program, rule };
}

/**
 * Записывает результат сверки одного правила. Меняет data, возвращает изменение или null.
 * Первая сверка черновика изменением не считается: сравнивать ещё не с чем.
 */
export function confirm(data, ref, value, today, { effective = null, affects = null } = {}) {
	const { firm, program, rule } = find(data, ...ref);
	const next = norm(value);
	if (!next) throw new Error('Пустое значение');
	if (!isDate(today)) throw new Error(`Плохая дата сверки: ${today}`);
	if (effective !== null && !isDate(effective)) throw new Error(`Плохая дата вступления: ${effective}`);

	const prev = rule.value;
	const wasConfirmed = rule.confirmedAt;
	rule.value = next;
	rule.confirmedAt = today;
	if (!wasConfirmed || norm(prev) === next) return null;

	const base = `${today}-${ref.join('-')}`;
	let id = base;
	for (let n = 2; data.changes.some((c) => c.id === id); n++) id = `${base}-${n}`;
	const change = {
		id,
		firm: firm.id,
		program: program.id,
		firmName: firm.name,
		programName: program.name,
		ruleId: rule.id,
		rule: rule.label,
		from: prev,
		to: next,
		previousCheck: wasConfirmed,
		foundAt: today,
		effective,
		affects,
		source: program.source,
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

/** Самая старая сверка среди правил фирмы. null, если хоть одно правило ещё не сверено. */
export function lastFullCheck(firm) {
	const dates = firm.programs.flatMap((p) => p.rules.map((r) => r.confirmedAt));
	return dates.includes(null) ? null : dates.sort()[0];
}

/** Данные для сайта и бота: только то, что сверил человек. */
export function publicFeed(data) {
	return {
		firms: data.firms.map((f) => ({
			id: f.id,
			name: f.name,
			lastFullCheck: lastFullCheck(f),
			programs: f.programs
				.map((p) => ({ ...p, rules: p.rules.filter((r) => r.confirmedAt) }))
				.filter((p) => p.rules.length > 0),
		})),
		changes: data.changes,
	};
}

export function validate(data) {
	const errors = [];
	const unique = (items, where) => {
		const seen = new Set();
		for (const { id } of items) {
			if (!/^[a-z0-9-]+$/.test(id ?? '')) errors.push(`${where}: плохой id "${id}"`);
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
			for (const r of p.rules) {
				if (!r.label?.trim() || (r.value === null ? r.confirmedAt !== null : !r.value?.trim())) errors.push(`${where}/${r.id}: пустое поле`);
				if (r.confirmedAt !== null && !isDate(r.confirmedAt)) errors.push(`${where}/${r.id}: плохая дата сверки`);
			}
		}
	}
	for (const c of data.changes) {
		https(c.source, c.id);
		if (!isDate(c.foundAt)) errors.push(`${c.id}: нет даты обнаружения`);
		if (c.effective !== null && !isDate(c.effective)) errors.push(`${c.id}: плохая дата вступления`);
		if (!c.from?.trim() || !c.to?.trim()) errors.push(`${c.id}: нет старого или нового значения`);
	}
	return errors;
}
