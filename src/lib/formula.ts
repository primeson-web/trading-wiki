// Разбирает строку «A = B / C × 100%» для блока <Formula>: деление становится дробью.
export type Part = string | { top: string; bottom: string };

/** Делит строку по разделителю, который стоит вне скобок */
function split(s: string, sep: string): string[] {
	const out = [''];
	let deep = 0;
	for (let i = 0; i < s.length; i++) {
		if (s[i] === '(') deep++;
		if (s[i] === ')') deep--;
		if (!deep && s.startsWith(sep, i)) { out.push(''); i += sep.length - 1; } else out[out.length - 1] += s[i];
	}
	return out.map((x) => x.trim());
}

/** Внешние скобки в дроби не нужны: их роль играет черта */
const bare = (s: string) => (s.startsWith('(') && closes(s) ? s.slice(1, -1) : s);
const closes = (s: string) => { let d = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') d++; if (s[i] === ')' && !--d) return i === s.length - 1; } return false; };

export function parseFormula(line: string): { name: string; parts: Part[] } {
	const eq = split(line, ' = '), name = eq.length > 1 ? eq.shift()! : '', body = eq.join(' = ');
	const div = split(body, ' / ');
	if (div.length !== 2) return { name, parts: [body] };
	const [bottom, ...rest] = split(div[1], ' × ');
	return { name, parts: [{ top: bare(div[0]), bottom: bare(bottom) }, ...(rest.length ? ['× ' + rest.join(' × ')] : [])] };
}
