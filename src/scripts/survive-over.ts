// Слой поверх графика игры: индикаторы, линии игрока, отметки сделок. Координаты берёт у графика, поэтому одинаков для 3D и 2D.
import type { Chart } from './survive-chart';
/** pts: номер места свечи и цена. null рвёт линию. */
export interface Stroke { pts: ([number, number] | null)[]; color: string; width?: number; dash?: number[] }
export interface Mark { i: number; v: number; dir: 1 | -1 | 0; color: string }
export interface Layer { strokes: Stroke[]; marks: Mark[] }

export function createOver(canvas: HTMLCanvasElement) {
	const c = canvas.getContext('2d')!;
	let blank = true;
	return (chart: Chart, { strokes, marks }: Layer, extra?: (c: CanvasRenderingContext2D) => void) => {
		if (!strokes.length && !marks.length && !extra) { if (!blank) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); blank = true; } return; }
		const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
		if (!w || !h) return;
		if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
		c.clearRect(0, 0, w, h);
		blank = false;
		c.lineJoin = 'round';
		for (const s of strokes) {
			c.strokeStyle = s.color; c.lineWidth = s.width ?? 1.5; c.setLineDash(s.dash ?? []);
			c.beginPath();
			let pen = false;
			for (const p of s.pts) {
				if (!p) { pen = false; continue; }
				const [x, y] = chart.at(p[0], p[1]);
				if (pen) c.lineTo(x, y); else c.moveTo(x, y);
				pen = true;
			}
			c.stroke();
		}
		c.setLineDash([]);
		for (const m of marks) {
			const [x, y] = chart.at(m.i, m.v);
			c.fillStyle = m.color; c.strokeStyle = '#05070b'; c.lineWidth = 2;
			c.beginPath();
			if (m.dir) { const d = m.dir * 7; c.moveTo(x, y + d * 0.4); c.lineTo(x - 6, y + d * 2); c.lineTo(x + 6, y + d * 2); c.closePath(); } else c.arc(x, y, 4.5, 0, 7);
			c.stroke(); c.fill();
		}
		extra?.(c);
	};
}
