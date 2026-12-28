// Сцены в статьях: человек с фонарём и каменные свечи, высоты которых считает src/lib/scenes.ts. Мир и свет те же, что на главной (world.js).
import * as T from 'three';
import World, { stoneList, farStones } from './world.js';

const TOP = 9, W = 1.9, GAP = 2.7, N = 20;

// stones: подвижные камни [вид, жар], по порядку. draw: ставит их и говорит, где стоит человек и подписи
const MODES = {
	// Слева потеря, под ногами остаток, справа подъём. Высоты в одном масштабе
	pit: {
		stones: [[0, 1.2], [-1, 0.12], [1, 1.3], [0, 0.6], [1, 0.6], [1, 0.7], [1, 0.4], [1, 0.4]],
		draw(S, { d }) {
			const low = TOP * (1 - d);
			S.box(0, -GAP, low, TOP, W); S.box(1, 0, 0, low, W); S.box(2, GAP, low, TOP, W);
			S.box(3, -GAP, low - 0.7, low, 0.14); S.box(4, GAP, TOP, TOP + 0.8, 0.14);
			S.box(5, -5.6, 6.1, TOP, W, -0.4); S.box(6, -5.6, 5.1, 6.1, 0.14, -0.4); S.box(7, -5.6, TOP, TOP + 0.7, 0.14, -0.6);
			return { man: [-0.1, low], labels: { loss: [-GAP, TOP + 1.5], need: [GAP, TOP + 1.5], left: [0, Math.min(low / 2, low - 0.6)] } };
		},
	},
	// Камень висит от входа вниз до стопа: высота это стоп, ширина это объём. Контур: объём, который не меняют
	size: {
		stones: [[0, 1.1], [3, -1], [-1, 0.1]],
		draw(S, { stop, lots, fixed }) {
			const h = stop * 0.105, k = Math.min(5, 5.5 / lots), w = Math.max(0.3, lots * k), f = Math.max(0.3, fixed * k), top = Math.min(TOP, 5 + h / 2), low = top - h, man = -Math.max(w / 2 + 1.6, 2.5);
			S.box(0, 0, low, top, w); S.box(1, w / 2 + f / 2 + 0.9, low, top, f); S.box(2, man, top - 0.35, top, 1.9);
			return { man: [man, top], labels: { lots: [0, top + 1], stop: [Math.min(man, -w / 2 - 1.8), Math.min((low + top) / 2, top - 1.4)], fixed: [w / 2 + f / 2 + 0.9, low - 0.9] } };
		},
	},
	// График из двадцати сделок. Человек стоит на итоге
	series: {
		stones: [...Array.from({ length: N }, () => [1, 1]), [-1, 0.2], [3, -0.6]],
		draw(S, { path }) {
			const lo = Math.min(...path), hi = Math.max(...path), k = Math.min(1.1, 7.6 / Math.max(1, hi - lo)), base = 4.4 - ((lo + hi) / 2) * k, y = (p) => base + p * k, X = (i) => (S.wide ? -7.1 : -5.5) + i * 0.555;
			for (let i = 0; i < N; i++) { const a = path[i], b = path[i + 1]; S.kind(i, b >= a ? 1 : 0); S.box(i, X(i), y(Math.min(a, b)), y(Math.max(a, b)), 0.46, 0, 0.9); }
			const end = y(path[N]); S.box(N, X(N) + 0.75, end - 0.4, end, 1.7);
			S.box(N + 1, X(N / 2), y(0) - 0.02, y(0) + 0.02, 13.4, -0.9, 0.06);
			return { man: [X(N) + 0.6, end], labels: { start: [X(0) - 1.2, y(0) + 0.1], end: [X(N) + 0.7, end - 1.1] } };
		},
	},
	// Средства рядом с залогом. Горячая плита поперёк контура: порог стоп-аута
	margin: {
		stones: [[0, 1.1], [-1, 0.12], [3, -1], [0, 2.4]],
		draw(S, { eq, m, out }) {
			const e = eq * TOP, g = m * TOP;
			S.box(0, -GAP, e, TOP, W); S.box(1, 0, 0, e, W); S.box(2, GAP, 0, g, W); S.box(3, GAP, g / 2 - 0.09, g / 2 + 0.09, W * 1.14, 0, W * 1.14);
			S.kind(1, out > 0.5 ? 0 : -1, 0.12 + out * 1.6);
			return { man: [-0.1, e], labels: { loss: [-GAP, TOP + 0.9], eq: [0, Math.min(e / 2, e - 0.6)], m: [GAP, g + 0.9], out: [GAP, g > 2.8 ? g / 2 - 0.8 : -0.8] } };
		},
	},
};

export default class Stage extends World {
	constructor(gl, low, kind) {
		const mode = typeof kind === 'string' ? MODES[kind] : kind; let r = 41; const rnd = () => { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; };
		super(gl, low, 0, { sun: new T.Vector3(26, 17, -46), list: stoneList((add) => { for (const [k, heat] of mode.stones) add(0, -60, 0, 1, 1, W, k, heat); if (!mode.clear) farStones((x, y, ...o) => add(x, y + 4, ...o), rnd); }) });
		this.mode = mode; this.now3 = null; this.speed = null; this.spots = {}; this.matrix = new T.Matrix4();
	}
	resize(w, h) {
		super.resize(w, h);
		this.wide = matchMedia('(min-width: 68.01rem)').matches; this.cam.fov = 30;
		// На широком экране слева стоит текст, поэтому сцена сдвинута вправо
		if (this.wide) this.cam.setViewOffset(w, h, -w * 0.17, 0, w, h); else this.cam.clearViewOffset();
		this.cam.updateProjectionMatrix();
	}
	/** Камень номер i от a до b по высоте */
	box(i, x, a, b, w, z = 0, deep = w < 0.2 ? w : W) {
		const d = this.mesh.geometry.attributes.dim, h = Math.max(0.03, b - a);
		d.setXYZ(i, w, h, deep); d.needsUpdate = true;
		this.mesh.setMatrixAt(i, this.matrix.makeTranslation(x, a + h / 2, z)); this.mesh.instanceMatrix.needsUpdate = true;
	}
	kind(i, k, heat) {
		const a = this.mesh.geometry.attributes.info;
		if (a.getX(i) === k && (heat === undefined || a.getZ(i) === heat)) return;
		a.setX(i, k); if (heat !== undefined) a.setZ(i, heat); a.needsUpdate = true;
	}
	/** Числа не прыгают, а догоняют цель пружиной */
	ease(goal, dt) {
		if (!this.now3 || dt === null) { this.now3 = structuredClone(goal); this.speed = {}; return; }
		const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, one = (x, v, g) => { for (let i = 0; i < n; i++) { v += ((g - x) * 30 - v * 10) * h; x += v * h; } return [x, v]; };
		for (const [k, g] of Object.entries(goal)) {
			if (Array.isArray(g)) { const v = this.speed[k] ??= g.map(() => 0); g.forEach((q, i) => { [this.now3[k][i], v[i]] = one(this.now3[k][i], v[i], q); }); }
			else [this.now3[k], this.speed[k]] = one(this.now3[k], this.speed[k] ?? 0, g);
		}
	}
	/** dt = null в ease ставит сцену сразу на место */
	view(t, dt, p, fade, goal) {
		this.ease(goal, dt);
		const at = this.mode.draw(this, this.now3), { cam } = this;
		this.look.lerp((this.to ??= new T.Vector2()).set(p.x - 0.5, p.y - 0.5), 1 - Math.exp(-dt * 1.6));
		const half = Math.tan(cam.fov * Math.PI / 360), far = Math.max(6.6 / half, (this.wide ? 12.5 : this.mode === MODES.pit || this.mode === MODES.margin ? 5 : 8) / (half * cam.aspect)), cx = this.wide ? -1.5 : 0;
		cam.position.set(cx + this.look.x * 3 + Math.sin(t * 0.11) * 0.3 - 1.5, 5.6 + this.look.y * 1.4, far); cam.lookAt(cx, 4.75, 0); cam.updateMatrixWorld();
		this.man.move(t, dt, at.man[0], at.man[1] + 0.03, 0.55, 0); this.man.updateMatrixWorld(true);
		this.paint(t, dt, p, fade, 0.1, 0.35);
		const v = this.at ??= new T.Vector3();
		for (const [k, [x, y]] of Object.entries(at.labels)) { v.set(x, y, W / 2).project(cam); this.spots[k] = [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5]; }
		return this.spots;
	}
}
