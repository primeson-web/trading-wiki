// Рисунки паспорта на canvas: защитная сетка, портрет, штампы и карточка 1080×1920. Одни и те же функции рисуют страницу и карточку.
import { breathe } from './warm.js';
import { LEVELS, type Passport, type Stamp } from '../lib/passport';

const F = "'Geologica Variable', 'Helvetica Neue', system-ui, sans-serif";
const AMBER = '#f2b86f', INK = '#eceaf0', MUTE = '#a5a4b3';
type Ctx = CanvasRenderingContext2D;
const P2 = Math.PI * 2;
const rand = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
export const fonts = () => Promise.all([200, 300, 500, 600].map((w) => document.fonts.load(`${w} 40px 'Geologica Variable'`, 'Ая0A'))).catch(() => {});

/** Холст по размеру элемента, с учётом плотности экрана. */
export function fit(cv: HTMLCanvasElement, w: number, h: number) {
	const k = Math.min(3, devicePixelRatio || 1), c = cv.getContext('2d')!;
	cv.width = Math.round(w * k); cv.height = Math.round(h * k); c.setTransform(k, 0, 0, k, 0, 0);
	return c;
}

/** Тонкие линии защитной сетки: две розетки и волны, как на настоящих документах. */
export function guilloche(c: Ctx, w: number, h: number, seed = 0) {
	c.save(); c.lineWidth = 0.7;
	const rose = (x: number, y: number, r: number, n: number, m: number, color: string) => {
		c.strokeStyle = color;
		for (let k = 0; k < 16; k++) {
			c.beginPath();
			for (let i = 0; i <= 360; i++) {
				const a = (i / 360) * P2, q = r * (0.62 + 0.3 * Math.sin(n * a + (k / 16) * P2) * Math.cos(m * a) + 0.08 * Math.sin((k / 16) * P2));
				c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
			}
			c.stroke();
		}
	};
	const s = Math.max(w, h);
	rose(w * (seed ? 0.18 : 0.86), h * 0.26, s * 0.42, 6, 2, '#f2b86f'); rose(w * (seed ? 0.9 : 0.12), h * 0.88, s * 0.36, 9, 3, '#8f8aa8');
	c.strokeStyle = '#48b795';
	for (let k = 0; k < 9; k++) {
		c.beginPath();
		for (let x = 0; x <= w; x += 4) c.lineTo(x, h * 0.58 + Math.sin(x / 46 + k * 0.35) * 16 * Math.cos(x / 170 + seed) + k * 3);
		c.stroke();
	}
	c.restore();
}

/** Портрет без лица: человек с фонарём на свече своего уровня. Впереди пустые свечи, их ещё не построили. */
export function portrait(c: Ctx, w: number, h: number, level: number, t = 0, total = LEVELS.length) {
	c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
	still(c, w, h, level, total); lantern(c, w, h, level, t, total);
	c.restore();
}
/** Портрет с живым фонарём: неподвижное рисуется один раз, каждый кадр только свет и искры */
export function livePortrait(c: Ctx, w: number, h: number, level: number, total = LEVELS.length) {
	const back = document.createElement('canvas'); back.width = c.canvas.width; back.height = c.canvas.height;
	const b = back.getContext('2d')!; b.setTransform(c.getTransform()); still(b, w, h, level, total);
	return (t: number) => { c.drawImage(back, 0, 0, w, h); lantern(c, w, h, level, t, total); };
}
const spot = (w: number, h: number, level: number, total: number) => {
	const cw = w / (total + 1.5), step = (h * 0.42) / total, base = h * 0.86, top = (i: number) => base - i * step - h * 0.05;
	return { cw, top, px: cw * (level - 0.1), py: top(level - 1) };
};
function still(c: Ctx, w: number, h: number, level: number, total: number) {
	const { cw, top, px, py } = spot(w, h, level, total);
	c.fillStyle = '#11121a'; c.fillRect(0, 0, w, h);
	const g = c.createRadialGradient(px + w * 0.09, py - h * 0.12, 0, px, py - h * 0.1, h * 0.75);
	g.addColorStop(0, '#d9945a'); g.addColorStop(0.16, '#8a5c43'); g.addColorStop(0.5, '#2b2632'); g.addColorStop(1, '#11121a');
	c.fillStyle = g; c.fillRect(0, 0, w, h);
	// Далёкие свечи в тумане
	const far = rand(97); c.fillStyle = '#0d0e15';
	for (let i = 0; i < 9; i++) { const x = ((i + far() * 0.6) / 9) * w * 1.1 - w * 0.05, y = h * (0.2 + far() * 0.42), bw = w * (0.05 + far() * 0.035); c.globalAlpha = 0.22 + far() * 0.2; c.fillRect(x, y, bw, h); c.fillRect(x + bw * 0.44, y - h * 0.07, bw * 0.12, h * 0.08); }
	c.globalAlpha = 1;
	for (let i = 0; i < total; i++) {
		const x = cw * (i + 0.5), y = top(i), bw = cw * 0.74, on = i < level;
		c.fillStyle = '#0b0c12'; c.strokeStyle = on ? (i === level - 1 ? AMBER : '#8f6a4a') : '#6f6d82'; c.lineWidth = w / 150;
		c.setLineDash(on ? [] : [w / 60, w / 50]);
		if (on) c.fillRect(x, y, bw, h);
		c.strokeRect(x, y, bw, h);
		if (i !== level - 1) { c.beginPath(); c.moveTo(x + bw / 2, y); c.lineTo(x + bw / 2, y - h * 0.05); c.stroke(); }
	}
	c.setLineDash([]);
	// Фигура: пальто, голова, рука с фонарём
	const u = h * 0.2, x = px - cw * 0.06, y = py;
	c.fillStyle = '#07080c'; c.strokeStyle = '#07080c'; c.lineCap = c.lineJoin = 'round';
	c.beginPath(); c.moveTo(x - u * 0.17, y - u * 0.16); c.quadraticCurveTo(x - u * 0.16, y - u * 0.74, x, y - u * 0.76); c.quadraticCurveTo(x + u * 0.15, y - u * 0.74, x + u * 0.17, y - u * 0.16); c.closePath(); c.fill();
	c.lineWidth = u * 0.1; c.beginPath(); c.moveTo(x - u * 0.07, y - u * 0.2); c.lineTo(x - u * 0.08, y - u * 0.02); c.moveTo(x + u * 0.07, y - u * 0.2); c.lineTo(x + u * 0.1, y - u * 0.02); c.stroke();
	c.beginPath(); c.arc(x + u * 0.01, y - u * 0.88, u * 0.105, 0, P2); c.fill();
	const lx = x + u * 0.42, ly = y - u * 0.4;
	c.lineWidth = u * 0.075; c.beginPath(); c.moveTo(x + u * 0.08, y - u * 0.66); c.lineTo(lx, ly - u * 0.12); c.stroke();
}
/** Свет фонаря и искры в момент t */
function lantern(c: Ctx, w: number, h: number, level: number, t: number, total: number) {
	const { cw, px, py } = spot(w, h, level, total), u = h * 0.2, x = px - cw * 0.06, lx = x + u * 0.42, ly = py - u * 0.4;
	const beat = 0.92 + 0.05 * Math.sin(t * 2.1) + 0.03 * Math.sin(t * 7.3 + 1), l = c.createRadialGradient(lx, ly, 0, lx, ly, u * beat);
	l.addColorStop(0, '#fff0d2'); l.addColorStop(0.1, '#ffd49c'); l.addColorStop(0.3, '#f2b86f66'); l.addColorStop(1, '#f2b86f00');
	c.fillStyle = l; c.fillRect(lx - u, ly - u, u * 2, u * 2);
	// Искры поднимаются от фонаря
	const sp = rand(31); c.fillStyle = '#ffd49c';
	for (let i = 0; i < 16; i++) { const v = 0.05 + sp() * 0.06, k = (sp() + t * v) % 1, x0 = (sp() - 0.5) * w * 0.7; c.globalAlpha = 0.75 * Math.sin(k * Math.PI) ** 2; c.beginPath(); c.arc(lx + x0 + Math.sin(k * 7 + i) * w * 0.025, ly + h * 0.16 - k * h * 0.6, w * (0.002 + sp() * 0.004), 0, P2); c.fill(); }
	c.globalAlpha = 1;
}

/** График прогресса: свеча на день. Пустые места пунктиром. */
export function climb(c: Ctx, w: number, h: number, list: { from: number; to: number }[], goal: number) {
	const N = 14, cw = w / N, hi = Math.max(goal, list.at(-1)?.to ?? 0) * 1.04, y = (v: number) => h - 2 - (v / hi) * (h - 12);
	c.save(); c.lineWidth = 1;
	c.strokeStyle = '#f2b86f8c'; c.setLineDash([3, 5]); c.beginPath(); c.moveTo(0, y(goal)); c.lineTo(w, y(goal)); c.stroke();
	const last = list.at(-1)?.to ?? 0;
	for (let i = list.length; i < N; i++) { const k = (i - list.length + 1) / (N - list.length), a = last + (goal - last) * (k - 1 / (N - list.length)), b = last + (goal - last) * k; c.strokeStyle = '#6f6d8280'; c.strokeRect(i * cw + cw * 0.2, y(b), cw * 0.6, Math.max(2, y(a) - y(b))); }
	c.setLineDash([]);
	list.forEach((d, i) => {
		const x = i * cw + cw * 0.2, top = y(d.to), bh = Math.max(3, y(d.from) - top), now = i === list.length - 1;
		c.shadowColor = AMBER; c.shadowBlur = now ? 14 : 0;
		const g = c.createLinearGradient(x, 0, x + cw * 0.6, 0); g.addColorStop(0, now ? '#ffd49c' : '#5cc9a6'); g.addColorStop(1, now ? '#c98645' : '#23705c');
		c.fillStyle = g; c.fillRect(x, top, cw * 0.6, bh); c.fillRect(x + cw * 0.27, top - 5, cw * 0.06, bh + 8);
	});
	c.restore();
}

// Знаки в поле 24×24
const GLYPH: Record<string, string> = {
	basics: 'M12 6v14M12 6C9.500 4.300 6 4 3 4.500v14c3-.5 6.500-.2 9 1.500 2.500-1.700 6-2 9-1.500v-14C18 4 14.500 4.300 12 6Z',
	markets: 'M3 20h18M5.500 20v-6h3v6M10.500 20V9h3v11M15.500 20V4h3v16',
	orders: 'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM10.900 10.900 20 20M16.500 16.500l2.500-2.500M13.800 13.800l2-2',
	risk: 'M12 3l8 3v6c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V6ZM12 8v5M12 16.200v.1',
	analysis: 'M17 10.500a6.500 6.500 0 1 1-13 0 6.500 6.500 0 0 1 13 0ZM15.300 15.300 21 21M7.500 12l2-3 2 2 2-3',
	economy: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
	why: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15.800 8.200 13.600 13.600 8.200 15.800 10.400 10.400Z',
	psychology: 'M4 18.500c0-1.700 3.600-2.500 8-2.500s8 .8 8 2.500S16.400 21 12 21s-8-.8-8-2.500ZM6.500 13.500c0-1.500 2.500-2.300 5.500-2.300s5.500.8 5.500 2.300-2.500 2.300-5.500 2.300-5.500-.8-5.500-2.300ZM8.800 8.800c0-1.400 1.400-2.300 3.200-2.300s3.200.9 3.200 2.300S13.800 11 12 11 8.800 10.200 8.800 8.800Z',
	prop: 'M4 8l4 4 4-7 4 7 4-4-1.500 10h-13ZM5.500 21h13',
	trainer: 'M15.500 6.500a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0ZM9 10h6M10.500 10c0 4-1 6-3 8h9c-2-2-3-4-3-8M6 21h12',
	survive: 'M6 3v4M6 14v4M4 7h4v7H4ZM12 7v3M12 17v4M10 10h4v7h-4ZM18 2v2M18 12v4M16 4h4v8h-4Z',
	neat: 'M4 12.500l5.500 5.500L20 6.500',
	memory: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v4h-4M12 8v4.500l3 2',
	'market-map': 'M4 12h5M9 12 15 5h5M9 12h11M9 12l6 7h5M17.500 2.500 20 5l-2.500 2.500M17.500 16.500 20 19l-2.500 2.500',
	'mistake-cost': 'M3 5l5 5 3-3 4 4M3 5v16h18M15 11l5 7M20 13.500V18h-4.500',
	'daily-question': 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4M10 13.500c0-1.200.9-2 2-2s2 .8 2 1.800c0 1.300-2 1.400-2 2.700M12 18v.1',
	other: 'M12 3l2.600 6 6.400.6-4.900 4.300 1.500 6.300L12 16.900 6.400 20.200l1.500-6.300L3 9.600 9.400 9Z',
};
const LOOK: Record<string, [shape: number, color: string, turn: number]> = {
	basics: [0, '#f2b86f', -0.12], markets: [2, '#5cc9a6', 0.09], orders: [1, '#b3a9e0', -0.06], risk: [3, '#ee7258', 0.1], analysis: [0, '#8fc4e8', 0.13], economy: [2, '#f2b86f', -0.1],
	why: [1, '#5cc9a6', 0.07], psychology: [0, '#b3a9e0', -0.14], prop: [3, '#f2b86f', -0.07], trainer: [1, '#8fc4e8', 0.08], survive: [0, '#ee7258', 0.1], neat: [2, '#5cc9a6', -0.09],
	memory: [3, '#b3a9e0', 0.11], 'market-map': [1, '#f2b86f', -0.05], 'mistake-cost': [1, '#ee7258', 0.06], 'daily-question': [0, '#5cc9a6', 0.08],
};
const dmy = (d: string) => d.split('-').reverse().join('.');

/** Текст по дуге. up: сверху, иначе снизу. */
function arc(c: Ctx, text: string, r: number, size: number, up: boolean) {
	c.font = `500 ${size}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle';
	const gap = size * 0.1, ws = [...text].map((x) => c.measureText(x).width + gap), sum = ws.reduce((a, b) => a + b, 0), dir = up ? 1 : -1;
	let a = -sum / 2 / r;
	[...text].forEach((ch, i) => {
		a += ws[i] / 2 / r;
		c.save(); c.rotate(dir * a); c.translate(0, up ? -r : r); c.fillText(ch, 0, 0); c.restore();
		a += ws[i] / 2 / r;
	});
}
function outline(c: Ctx, shape: number, r: number) {
	c.beginPath();
	if (shape === 0) c.arc(0, 0, r, 0, P2);
	else if (shape === 1) c.roundRect(-r * 0.98, -r * 0.74, r * 1.96, r * 1.48, r * 0.12);
	else if (shape === 2) { for (let i = 0; i < 8; i++) c.lineTo(Math.cos((i + 0.5) * P2 / 8) * r * 1.03, Math.sin((i + 0.5) * P2 / 8) * r * 1.03); c.closePath(); }
	else for (let i = 0; i <= 180; i++) { const a = (i / 180) * P2, q = r * (0.965 + 0.035 * Math.cos(a * 20)); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
}

/** Штамп радиусом r с центром в (x, y). Неполученный: пунктирное место под штамп. */
export function stampAt(c: Ctx, s: Stamp, x: number, y: number, r: number) {
	const [shape, color, turn] = LOOK[s.id] ?? [hash(s.id) % 4, AMBER, 0.08], k = c.getTransform().a, size = Math.ceil(r * 2.4 * k);
	const cv = document.createElement('canvas'); cv.width = cv.height = size;
	const d = cv.getContext('2d')!;
	d.setTransform(size / 240, 0, 0, size / 240, size / 2, size / 2);
	d.lineCap = d.lineJoin = 'round';
	const glyph = (gs: number, gy: number, lw: number) => { d.save(); d.translate(-gs / 2, gy - gs / 2); d.scale(gs / 24, gs / 24); d.lineWidth = (lw * 24) / gs; d.stroke(new Path2D(GLYPH[s.id] ?? GLYPH.other)); d.restore(); };
	if (!s.date) {
		d.strokeStyle = '#8f8da3'; d.globalAlpha = 0.7; d.lineWidth = 1.8; d.setLineDash([5, 7]); outline(d, shape, 92); d.stroke(); d.setLineDash([]);
		d.globalAlpha = 0.75; glyph(72, 0, 2.6);
	} else {
		d.rotate(turn); d.strokeStyle = d.fillStyle = color;
		d.lineWidth = 4.5; outline(d, shape, 96); d.stroke(); d.lineWidth = 1.6; outline(d, shape, 88); d.stroke();
		const name = s.name.toUpperCase(), date = dmy(s.date);
		if (shape === 1) {
			let f = 21; d.textAlign = 'center'; d.textBaseline = 'middle';
			do d.font = `500 ${f}px ${F}`; while (d.measureText(name).width > 156 && --f > 9);
			d.fillText(name, 0, -44); d.fillRect(-78, -29, 156, 1.6); glyph(48, 1, 3.4); d.fillRect(-78, 31, 156, 1.6);
			d.font = `500 19px ${F}`; d.fillText(date, 0, 47);
		} else {
			// Длинное название не должно встретиться с датой внизу
			let f = 18; do d.font = `500 ${f}px ${F}`; while ((d.measureText(name).width + name.length * f * 0.1) / 71 > 3.9 && --f > 9);
			arc(d, name, 71, f, true); arc(d, date, 71, 15, false);
			d.lineWidth = 1.6; d.beginPath(); d.arc(0, 0, 54, 0, P2); d.stroke(); glyph(58, 0, 3.6);
		}
		// Краска легла неровно
		const rnd = rand(hash(s.id)); d.globalCompositeOperation = 'destination-out'; d.fillStyle = '#000';
		for (let i = 0; i < 420; i++) { d.globalAlpha = 0.25 + rnd() * 0.6; d.beginPath(); d.arc((rnd() - 0.5) * 220, (rnd() - 0.5) * 220, 0.3 + rnd() * 1.1, 0, P2); d.fill(); }
		const a = rnd() * P2, m = d.createRadialGradient(Math.cos(a) * 80, Math.sin(a) * 80, 0, Math.cos(a) * 80, Math.sin(a) * 80, 90);
		m.addColorStop(0, '#0008'); m.addColorStop(1, '#0000'); d.globalAlpha = 1; d.fillStyle = m; d.fillRect(-120, -120, 240, 240);
	}
	c.drawImage(cv, x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
}

/** Карточка 1080×1920 для сторис. */
export async function card(p: Passport, name: string, lines: [string, string], url: string): Promise<Blob> {
	await fonts();
	const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
	const c = cv.getContext('2d')!;
	const text = (s: string, x: number, y: number, size: number, weight = 300, color = INK, align: CanvasTextAlign = 'left', max = 0) => {
		c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = color;
		do c.font = `${weight} ${size}px ${F}`; while (max && c.measureText(s).width > max && --size > 12);
		c.fillText(s, x, y);
	};
	c.fillStyle = '#0c0d14'; c.fillRect(0, 0, 1080, 1920);
	const g = c.createRadialGradient(860, 260, 0, 860, 260, 1300);
	g.addColorStop(0, '#6b4c39'); g.addColorStop(0.42, '#2b2632'); g.addColorStop(1, '#0c0d1400');
	c.fillStyle = g; c.fillRect(0, 0, 1080, 1920);
	text('Паспорт трейдера', 72, 236, 84, 200);

	const X = 48, Y = 300, W = 984, H = 1310;
	c.save(); c.beginPath(); c.roundRect(X, Y, W, H, 28); c.clip();
	c.fillStyle = '#14151f'; c.fillRect(X, Y, W, H);
	c.translate(X, Y); c.globalAlpha = 0.17; c.lineWidth = 1; guilloche(c, W, H); c.restore();
	c.strokeStyle = '#f2b86f66'; c.lineWidth = 2; c.beginPath(); c.roundRect(X, Y, W, H, 28); c.stroke();

	await breathe();
	c.save(); c.translate(88, 344); portrait(c, 270, 350, p.level.n); c.strokeStyle = '#f2b86f8c'; c.lineWidth = 2; c.strokeRect(0, 0, 270, 350); c.restore();
	if (name) text(name, 400, 396, 52, 300, INK, 'left', 590);
	const y = name ? 0 : -52;
	text(`Уровень ${p.level.n} из ${LEVELS.length}`, 400, 462 + y, 30, 300, MUTE);
	text(p.level.name, 400, 526 + y, 56, 300, AMBER, 'left', 590);
	([['Очки', p.points], ['Статьи', p.counts.articles], ['Сделки без ошибок', p.counts.clean]] as const).forEach(([k, v], i) => { const x = 400 + [0, 160, 330][i]; text(k, x, 628, 26, 300, MUTE); text(String(v), x, 682, 46, 300); });

	// Полученные впереди. Рядов столько, сколько нужно, штампы подстраиваются под высоту
	const list = [...p.stamps.filter((s) => s.date), ...p.stamps.filter((s) => !s.date)].slice(0, 20), rows = Math.ceil(list.length / 4), rh = 736 / rows, sr = Math.min(106, rh * 0.45);
	for (const [i, s] of list.entries()) { if (i % 2 === 0) await breathe(); const row = Math.floor(i / 4), n = Math.min(4, list.length - row * 4); stampAt(c, s, 540 + (i % 4 - (n - 1) / 2) * (sr * 2 + (W - 24 - sr * 8) / 4), 726 + rh * (row + 0.5), sr); }
	c.fillStyle = '#0c0d14b3'; c.fillRect(X + 1, 1468, W - 2, 112);
	c.font = `300 34px ${F}`; c.fillStyle = '#cfced9'; c.textAlign = 'center';
	lines.forEach((l, k) => [...l].forEach((ch, i) => c.fillText(ch, 88 + (904 * (i + 0.5)) / l.length, 1515 + k * 44)));

	text('А какой уровень у тебя?', 72, 1710, 50, 300, AMBER);
	text(url.replace(/^https?:\/\//, '').replace(/\/$/, ''), 72, 1764, 32, 300, INK, 'left', 936);
	text('Уровень показывает, сколько изучено на сайте. Это не допуск к торговле на деньги.', 72, 1824, 25, 300, MUTE, 'left', 936);
	return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('card'))), 'image/png'));
}
