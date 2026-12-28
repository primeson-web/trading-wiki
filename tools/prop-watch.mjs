// Сверка правил проп-фирм вручную.
//   npm run prop            что пора сверить
//   npm run prop check ftmo сверка одной фирмы: открой ссылку и сравни
//   npm run prop retract <id> "причина"
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { confirm, describe, format, isDate, oldestCheck, parse, priceSize, retract, validate } from './prop-rules.mjs';

const FILE = process.env.PROP_RULES_FILE ?? new URL('../src/data/prop-firms.json', import.meta.url);
const data = JSON.parse(readFileSync(FILE, 'utf8'));
const today = new Date().toISOString().slice(0, 10);

function save() {
	const errors = validate(data);
	if (errors.length) throw new Error(`Не сохранено:\n${errors.join('\n')}`);
	writeFileSync(FILE, JSON.stringify(data, null, '\t') + '\n');
}

async function check(firmId) {
	const firm = data.firms.find((f) => f.id === firmId);
	if (!firm) throw new Error(`Фирмы: ${data.firms.map((f) => f.id).join(', ')}`);
	const rl = createInterface({ input: process.stdin });
	const lines = rl[Symbol.asyncIterator]();
	const ask = async (q) => {
		process.stdout.write(q);
		const { value, done } = await lines.next();
		if (done) throw new Error('\nВвод прерван, ничего не сохранено.');
		return value.trim();
	};
	const askDate = async (q) => {
		for (;;) {
			const s = await ask(q);
			if (!s) return null;
			if (isDate(s)) return s;
			console.log('    Формат ГГГГ-ММ-ДД.');
		}
	};

	console.log(`${firm.name}. Enter: совпадает. Новое значение: изменилось. «-»: пропустить. Правила нет: «нет». Этапы через «/»: 8/5.`);
	const found = [];
	const askRule = async (program, rule) => {
		const { label } = describe(rule.id);
		const now = rule.value === null ? 'впиши со страницы' : format(rule.id, rule.value, program.currency);
		for (;;) {
			const answer = await ask(`  ${label}: ${now}${rule.confirmedAt ? '' : ' [черновик]'} > `);
			if (answer === '-' || (!answer && rule.value === null)) return;
			let value = rule.value;
			try {
				if (answer) value = parse(rule.id, answer);
			} catch (e) {
				console.log(`    ${e.message}`);
				continue;
			}
			const details = {};
			if (rule.confirmedAt && JSON.stringify(value) !== JSON.stringify(rule.value)) {
				details.effective = await askDate('    Когда вступает в силу, ГГГГ-ММ-ДД (Enter: фирма не указала) > ');
				details.affects = (await ask('    Кого касается (Enter: фирма не указала) > ')) || null;
			}
			const change = confirm(data, [firm.id, program.id, rule.id], value, today, details);
			if (change) found.push({ ...change, currency: program.currency });
			return;
		}
	};
	const askNewPrices = async (program) => {
		for (;;) {
			const answer = await ask('  Новые цены, размер=цена через пробел: 10000=59 25000=119 (Enter: нет) > ');
			if (!answer) return;
			try {
				const pairs = answer.split(' ').filter(Boolean).map((pair) => {
					const [size, price] = pair.split('=');
					const id = `price-${size}`;
					if (!priceSize(id) || price === undefined) throw new Error(`Не понял: ${pair}`);
					if (program.rules.some((r) => r.id === id)) throw new Error(`Цена за ${size} уже есть, она спрашивается выше`);
					return [id, parse(id, price)];
				});
				for (const [id, value] of pairs) confirm(data, [firm.id, program.id, id], value, today);
				return;
			} catch (e) {
				console.log(`    ${e.message}`);
			}
		}
	};
	for (const program of firm.programs) {
		console.log(`\n${program.name}\n${program.source}`);
		for (const rule of program.rules.filter((r) => !priceSize(r.id))) await askRule(program, rule);
		console.log(`  Цены (${program.currency}): ${program.priceSource ?? 'ссылка не указана, впиши priceSource в prop-firms.json'}`);
		for (const rule of program.rules.filter((r) => priceSize(r.id))) await askRule(program, rule);
		await askNewPrices(program);
	}
	rl.close();
	save();
	console.log(`\nСохранено. Изменений: ${found.length}.`);
	for (const c of found) console.log(`  ${c.id}: ${format(c.ruleId, c.from, c.currency)} → ${format(c.ruleId, c.to, c.currency)}`);
}

function status() {
	for (const f of data.firms) {
		const last = oldestCheck(f);
		const days = last && Math.round((Date.parse(today) - Date.parse(last)) / 864e5);
		console.log(`${f.id.padEnd(20)} ${last ? `самая старая сверка ${last}, дней назад: ${days}` : 'ещё не сверена'}`);
	}
}

const [cmd, ...args] = process.argv.slice(2);
try {
	if (cmd === 'check') await check(args[0]);
	else if (cmd === 'retract') {
		retract(data, args[0], args[1], today);
		save();
		console.log('Отозвано.');
	} else if (!cmd) status();
	else throw new Error('Команды: check <фирма>, retract <id> "причина"');
} catch (e) {
	console.error(e.message);
	process.exitCode = 1;
}
