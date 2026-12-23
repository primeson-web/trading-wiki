// Сверка правил проп-фирм вручную.
//   npm run prop            что пора сверить
//   npm run prop check ftmo сверка одной фирмы: открой ссылку и сравни
//   npm run prop retract <id> "причина"
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { confirm, isDate, lastFullCheck, retract, validate } from './prop-rules.mjs';

const FILE = process.env.PROP_RULES_FILE ?? new URL('../src/data/prop-watch.json', import.meta.url);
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

	console.log(`${firm.name}. Enter: совпадает. Новое значение: изменилось. «-»: пропустить. Правила нет: напиши «нет».`);
	const found = [];
	for (const program of firm.programs) {
		console.log(`\n${program.name}\n${program.source}`);
		for (const rule of program.rules) {
			const draft = rule.confirmedAt ? '' : ' [черновик]';
			const answer = await ask(`  ${rule.label}: ${rule.value ?? 'впиши со страницы'}${draft} > `);
			if (answer === '-' || (!answer && rule.value === null)) continue;
			const value = answer || rule.value;
			const details = {};
			if (rule.confirmedAt && value !== rule.value) {
				details.effective = await askDate('    Когда вступает в силу, ГГГГ-ММ-ДД (Enter: фирма не указала) > ');
				details.affects = (await ask('    Кого касается (Enter: фирма не указала) > ')) || null;
			}
			const change = confirm(data, [firm.id, program.id, rule.id], value, today, details);
			if (change) found.push(change);
		}
	}
	rl.close();
	save();
	console.log(`\nСохранено. Изменений: ${found.length}.`);
	for (const c of found) console.log(`  ${c.id}: ${c.from} → ${c.to}`);
}

function status() {
	for (const f of data.firms) {
		const last = lastFullCheck(f);
		const days = last && Math.round((Date.parse(today) - Date.parse(last)) / 864e5);
		console.log(`${f.id.padEnd(20)} ${last ? `сверено ${last}, дней назад: ${days}` : 'сверена не полностью'}`);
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
