// Карточка результата 1080×1920 (сторис, Reels, TikTok): счёт игрока как график из свечей, одна свеча = одна сделка.
import { MODES, START, type Mode, type Summary, type Trade } from '../lib/survive';

const F = "'Unbounded Variable', system-ui, sans-serif", T = "'Manrope Variable', system-ui, sans-serif";
const num = (n: number, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
export const signed = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${num(Math.abs(n), d)}%`;

export async function drawCard(trades: Trade[], s: Summary, mode: Mode, url: string, title: [string, string], label: string): Promise<Blob> {
	await Promise.all([document.fonts.load(`700 80px ${F}`, 'Ая0'), document.fonts.load(`500 40px ${T}`, 'Ая0')]).catch(() => {});
	const cv = document.createElement('canvas');
	cv.width = 1080; cv.height = 1920;
	const c = cv.getContext('2d')!;
	const main = s.dead ? '#ff4d5e' : '#19d38f';
	c.fillStyle = '#05070b'; c.fillRect(0, 0, 1080, 1920);
	const g = c.createRadialGradient(540, 940, 0, 540, 940, 900);
	g.addColorStop(0, s.dead ? '#35101a' : '#0c3327'); g.addColorStop(1, '#05070b00');
	c.fillStyle = g; c.fillRect(0, 0, 1080, 1920);

	const text = (str: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = align; c.fillText(str, x, y); };
	text(label, 80, 210, `600 38px ${T}`, '#ffd166');
	text(title[0], 80, 330, `700 ${title[0].length > 13 ? 66 : 88}px ${F}`, '#e8edf5');
	text(title[1], 80, 425, `700 ${title[1].length > 20 ? 46 : 58}px ${F}`, main);

	const box = { x: 80, y: 540, w: 920, h: 720 };
	const floor = START * MODES[mode].floor;
	let lo = floor, hi = START;
	if (MODES[mode].target) hi = START * MODES[mode].target!;
	for (const t of trades) { lo = Math.min(lo, t.eq); hi = Math.max(hi, t.eq); }
	lo = Math.log(Math.max(lo, 1)); hi = Math.log(hi); const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
	const y = (v: number) => box.y + (1 - (Math.log(Math.max(v, 1)) - lo) / (hi - lo)) * box.h;
	for (const [v, color, name] of [[START, '#7fe9ff', 'старт'], [floor, '#ff4d5e', 'конец игры'], ...(MODES[mode].target ? [[START * MODES[mode].target!, '#19d38f', 'цель'] as const] : [])] as const) {
		c.strokeStyle = color; c.globalAlpha = 0.6; c.lineWidth = 3; c.setLineDash([14, 12]);
		c.beginPath(); c.moveTo(box.x, y(v)); c.lineTo(box.x + box.w, y(v)); c.stroke();
		c.globalAlpha = 1; c.setLineDash([]);
		text(name, box.x + box.w, y(v) - 12, `600 28px ${T}`, color, 'right');
	}
	const sp = box.w / Math.max(trades.length, 24), dx = 5, dy = -5;
	let prev = START;
	trades.forEach((t, i) => {
		const up = t.eq >= prev, x = box.x + i * sp + 1, top = Math.min(y(prev), y(t.eq)), h = Math.max(Math.abs(y(prev) - y(t.eq)), 4), w = sp * 0.72;
		c.shadowColor = up ? '#19d38f' : '#ff4d5e'; c.shadowBlur = 18;
		c.fillStyle = up ? '#19d38f' : '#ff4d5e'; c.fillRect(x, top, w, h);
		c.shadowBlur = 0;
		// боковая и верхняя грани, чтобы свеча читалась объёмной
		c.fillStyle = up ? '#0c7a53' : '#97222f';
		c.beginPath(); c.moveTo(x + w, top); c.lineTo(x + w + dx, top + dy); c.lineTo(x + w + dx, top + h + dy); c.lineTo(x + w, top + h); c.fill();
		c.fillStyle = up ? '#8af0c8' : '#ffa3ac';
		c.beginPath(); c.moveTo(x, top); c.lineTo(x + dx, top + dy); c.lineTo(x + w + dx, top + dy); c.lineTo(x + w, top); c.fill();
		prev = t.eq;
	});

	const stats: [string, string][] = [
		['Итог счёта', signed((s.final / START - 1) * 100)],
		['Глубже всего просел', `−${num(s.maxDD * 100, 1)}%`],
		['Прибыльных сделок', `${num((s.wins / Math.max(s.n, 1)) * 100)}%`],
		['Убытков подряд', `${s.lossStreak}`],
	];
	stats.forEach(([k, v], i) => {
		const x = 80 + (i % 2) * 470, yy = 1360 + Math.floor(i / 2) * 150;
		text(k, x, yy, `500 32px ${T}`, '#8b97a8');
		text(v, x, yy + 62, `700 52px ${F}`, '#e8edf5');
	});
	text('А сколько протянешь ты?', 80, 1690, `700 44px ${F}`, '#ffd166');
	text(url.replace(/^https?:\/\//, '').replace(/\/$/, ''), 80, 1745, `600 32px ${T}`, '#e8edf5');
	text('Учебная игра на исторических курсах. Не инвестиционная рекомендация.', 80, 1800, `500 25px ${T}`, '#8b97a8');
	return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('card'))), 'image/png'));
}
