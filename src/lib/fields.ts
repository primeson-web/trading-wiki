// Поля инструментов: помнят последнее значение в браузере и открываются с настройками из ссылки (?w=45&rr=1.5).
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// Подходит ли значение полю. Из адресной строки может прийти что угодно.
function fits(el: Field, value: string) {
	if (value.length > 20000) return false;
	if (el instanceof HTMLSelectElement) return [...el.options].some((o) => o.value === value);
	if (el instanceof HTMLTextAreaElement) return true;
	if (el.type !== 'number' && el.type !== 'range') return true;
	const n = parseFloat(value);
	return /^-?\d*\.?\d+$/.test(value) && (el.min === '' || n >= +el.min) && (el.max === '' || n <= +el.max);
}

export function remember(root: HTMLElement, key: string) {
	const fields = [...root.querySelectorAll<Field>('input[name], select[name], textarea[name]')].filter((f) => f.type !== 'file');
	const shared = fields.filter((f) => !(f instanceof HTMLTextAreaElement)); // длинные списки в ссылку не кладём
	const put = (el: Field, value: unknown) => {
		if (typeof value === 'string' && value !== '' && fits(el, value)) el.value = value;
	};
	try {
		const saved = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {};
		fields.forEach((f) => put(f, saved[f.name]));
	} catch { /* хранилище закрыто: остаются значения по умолчанию */ }
	const query = new URLSearchParams(location.search);
	shared.forEach((f) => put(f, query.get(f.name)));

	const save = () => {
		try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(fields.map((f) => [f.name, f.value])))); } catch { /* без сохранения */ }
	};
	root.addEventListener('input', save);

	const link = () => {
		const u = new URL(location.pathname, location.origin);
		shared.filter((f) => f.value !== '').forEach((f) => u.searchParams.set(f.name, f.value));
		return u.href;
	};
	const btn = root.querySelector<HTMLButtonElement>('[data-act=share]');
	const label = btn?.textContent ?? '';
	btn?.addEventListener('click', async () => {
		let ok = true;
		try { await navigator.clipboard.writeText(link()); } catch { ok = false; }
		btn.textContent = ok ? 'Ссылка скопирована' : 'Не удалось скопировать';
		setTimeout(() => (btn.textContent = label), 2000);
	});
	return { save };
}
