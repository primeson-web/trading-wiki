// Сцена «Яма»: человек с фонарём стоит на том, что осталось от счёта. Слева красная свеча просадки, справа зелёная, по которой выбираться.
// Высоты честные: столб под ногами это остаток, зелёная свеча это потеря, их отношение и есть процент восстановления.
import * as T from 'three';
import World, { stoneList, farStones } from './world.js';

const TOP = 9, W = 1.9, GAP = 2.7;
const LEAD = [[-5.6, 6.1, TOP, 1]];

function pitStones(add, r) {
	// Три подвижные свечи идут первыми: красная, столб, зелёная и их тени
	add(-GAP, 0, 0, W, 1, W, 0, 1.2); add(0, 0, 0, W, 1, W, -1, 0.12); add(GAP, 0, 0, W, 1, W, 1, 1.3);
	add(-GAP, 0, 0, 0.14, 1, 0.14, 0, 0.6); add(GAP, 0, 0, 0.14, 1, 0.14, 1, 0.6);
	for (const [x, a, b, k] of LEAD) { add(x, (a + b) / 2, -0.4, W, b - a, W, k, 0.7); add(x, a - 0.5, -0.4, 0.14, 1, 0.14, k, 0.4); add(x, b + 0.35, -0.6, 0.14, 0.7, 0.14, k, 0.4); }
	farStones((x, y, ...o) => add(x, y + 4, ...o), r);
}

export default class Pit extends World {
	constructor(gl, low) {
		let r = 41; const rnd = () => { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; };
		super(gl, low, 0, { sun: new T.Vector3(26, 17, -46), list: stoneList((add) => pitStones(add, rnd)) });
		this.depth = 0; this.speed = 0; this.spots = {};
	}
	resize(w, h) {
		super.resize(w, h);
		this.wide = w / h > 1.25; this.cam.fov = 30;
		// На широком экране слева стоит текст, поэтому сцена сдвинута вправо
		if (this.wide) this.cam.setViewOffset(w, h, -w * 0.17, 0, w, h); else this.cam.clearViewOffset();
		this.cam.updateProjectionMatrix();
	}
	set(i, x, y, h, w) {
		const d = this.mesh.geometry.attributes.dim, z = d.getZ(i), m = this.m ??= new T.Matrix4();
		d.setXYZ(i, w ?? d.getX(i), Math.max(0.05, h), z); d.needsUpdate = true;
		this.mesh.setMatrixAt(i, m.makeTranslation(x, y, i > 2 ? -0.2 : 0)); this.mesh.instanceMatrix.needsUpdate = true;
	}
	/** goal: просадка 0..1 */
	scene3(t, dt, p, fade, goal) {
		const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
		for (let i = 0; i < n; i++) { this.speed += ((goal - this.depth) * 30 - this.speed * 10) * h; this.depth += this.speed * h; }
		const d = Math.min(0.95, Math.max(0.004, this.depth)), low = TOP * (1 - d), mid = (TOP + low) / 2, { cam } = this;
		this.set(0, -GAP, mid, TOP - low); this.set(1, 0, low / 2, low); this.set(2, GAP, mid, TOP - low);
		this.set(3, -GAP, low - 0.35, 0.7); this.set(4, GAP, TOP + 0.4, 0.8);
		this.look.lerp((this.to ??= new T.Vector2()).set(p.x - 0.5, p.y - 0.5), 1 - Math.exp(-dt * 1.6));
		const half = Math.tan(cam.fov * Math.PI / 360), far = Math.max(6.6 / half, (this.wide ? 12.5 : 5) / (half * cam.aspect)), cx = this.wide ? -1.5 : 0;
		cam.position.set(cx + this.look.x * 3 + Math.sin(t * 0.11) * 0.3 - 1.5, 5.6 + this.look.y * 1.4, far); cam.lookAt(cx, 4.75, 0); cam.updateMatrixWorld();
		this.man.move(t, dt, -0.1, low + 0.03, 0.55, 0); this.man.updateMatrixWorld(true);
		this.paint(t, dt, p, fade, 0.1, 0.35);
		const v = this.at ??= new T.Vector3(), at = (k, x, y) => { v.set(x, y, W / 2).project(cam); this.spots[k] = [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5]; };
		at('loss', -GAP, TOP + 1.5); at('need', GAP, TOP + 1.5); at('left', 0, Math.min(low / 2, low - 0.6));
		return this.spots;
	}
}
