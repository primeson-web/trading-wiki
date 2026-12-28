// График «Вопроса дня» из каменных свечей. Человек с фонарём стоит на последней свече, дальше туман: будущего ещё не видно.
// Место каждой свечи считает страница в пикселях (Layout в DailyQuestion.astro), здесь те же места переводятся в мир.
import Stage from './stage.js';

/** Сколько свечей помещается: тело и тень на каждую. */
export const MAX = 44;
const stones = Array.from({ length: MAX * 2 }, (_, i) => [1, i < MAX ? 0.5 : 0.3]);

export default class DayScene extends Stage {
	constructor(gl, low) { /* clear: без чужих свечей в дымке, их можно принять за график */ super(gl, low, { stones, clear: true }); }
	resize(w, h) { super.resize(w, h); this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.w = w; }
	/** at: { w, h, step, bars: [{ x, top, low, hi, lo, up, k }], man: { x, y, air } } в пикселях страницы. Возвращает сдвиг подписей. */
	view(t, dt, p, fade, at) {
		const { cam } = this, K = 0.46 / at.step, X = (x) => (x - at.w / 2) * K, Y = (y) => (at.h / 2 - y) * K + 5, wide = at.step * 0.72 * K;
		for (let i = 0; i < MAX; i++) {
			const b = at.bars[i];
			if (!b || b.k <= 0) { this.box(i, 0, -60, -60, 0.1); this.box(MAX + i, 0, -60, -60, 0.1); continue; }
			// Новая свеча вырастает из своей середины
			const m = (b.top + b.low) / 2, g = (y) => Y(m + (y - m) * b.k), kind = b.up ? 1 : 0;
			this.kind(i, kind, b.hot ? 2.6 : 0.9); this.kind(MAX + i, kind, 0.3);
			this.box(i, X(b.x), g(b.low), Math.max(g(b.top), g(b.low) + 0.06), wide, 0, wide);
			this.box(MAX + i, X(b.x), g(b.lo), g(b.hi), 0.085, -0.1, 0.085);
		}
		this.look.x += (p.x - 0.5 - this.look.x) * (1 - Math.exp(-dt * 1.6)); this.look.y += (p.y - 0.5 - this.look.y) * (1 - Math.exp(-dt * 1.6));
		const far = (at.h * K) / 2 / Math.tan((cam.fov * Math.PI) / 360), sx = this.look.x * far * 0.018, sy = this.look.y * far * 0.014;
		// Камера сдвигается, но не поворачивается: уровни и подписи остаются ровно на своих ценах
		cam.position.set(sx, 5 + sy, far); cam.rotation.set(0, 0, 0); cam.updateMatrixWorld();
		this.man.move(t, dt, X(at.man.x), Y(at.man.y) + 0.03, 0.4, at.man.air); this.man.scale.multiplyScalar(at.man.size / (1.7 / K)); this.man.updateMatrixWorld(true);
		this.paint(t, dt, p, fade, 0.15, 0.25);
		return [-sx / K, sy / K];
	}
}
