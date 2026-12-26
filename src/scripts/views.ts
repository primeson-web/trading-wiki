// Живые 3D-предметы в карточках и заголовках. Один общий WebGL-рендер рисует видимые предметы
// и копирует кадр в обычные 2D-холсты: сколько бы предметов ни было, контекст один.
import * as THREE from 'three';
import { build, objectCamera, studio, REST } from './models';

type View = { el: HTMLElement; cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; g: THREE.Group; hit: HTMLElement; seen: boolean; hover: number; want: number; tx: number; ty: number; rx: number; ry: number; ph: number; k: number };

export function initViews(els: HTMLElement[]) {
	const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
	const scene = new THREE.Scene();
	studio(renderer, scene);
	const env = scene.environmentRotation;
	const cam = objectCamera();
	const views: View[] = els.map((el, i) => {
		const cv = document.createElement('canvas');
		el.append(cv);
		const g = build(el.dataset.obj!);
		g.visible = false;
		scene.add(g);
		const v: View = { el, cv, ctx: cv.getContext('2d')!, g, hit: el.closest<HTMLElement>('a, .pfx-title') ?? el, seen: false, hover: 0, want: 0, tx: 0, ty: 0, rx: 0, ry: 0, ph: i * 1.7, k: -1 };
		v.hit.addEventListener('pointermove', (e) => {
			const r = v.hit.getBoundingClientRect();
			v.tx = (e.clientX - r.left) / r.width - 0.5; v.ty = (e.clientY - r.top) / r.height - 0.5; v.want = 1;
		}, { passive: true });
		v.hit.addEventListener('pointerleave', () => { v.tx = v.ty = v.want = 0; });
		return v;
	});
	const io = new IntersectionObserver((es) => es.forEach((e) => { views.find((v) => v.el === e.target)!.seen = e.isIntersecting; }));
	views.forEach((v) => io.observe(v.el));

	let size = 0, last = performance.now();
	(function frame(now = performance.now()) {
		requestAnimationFrame(frame);
		const dt = Math.min((now - last) / 1000, 0.1);
		last = now;
		if (document.hidden) return;
		const t = now / 1000;
		env.y = Math.sin(t * 0.22) * 0.4; // блики медленно идут по металлу
		for (const v of views) {
			if (!v.seen) continue;
			const px = Math.min(720, Math.round(v.cv.clientWidth * Math.min(devicePixelRatio, 2)));
			if (!px) continue;
			if (px !== size) { renderer.setSize(px, px, false); size = px; }
			if (v.cv.width !== px) v.cv.width = v.cv.height = px;
			const k = 1 - Math.exp(-dt * 3);
			v.hover += (v.want - v.hover) * k; v.rx += (v.ty * 0.35 - v.rx) * k; v.ry += (v.tx * 0.9 - v.ry) * k;
			v.g.rotation.set(REST.x + v.rx, REST.y + v.ry + Math.sin(t * 0.28 + v.ph) * 0.4, 0);
			if (v.el.dataset.scroll !== undefined && v.g.userData.pose) {
				const r = v.el.getBoundingClientRect(), at = Math.min(1, Math.max(0, (innerHeight * 0.88 - r.top - r.height / 2) / (innerHeight * 0.6)));
				v.k = v.k < 0 ? at : v.k + (at - v.k) * (1 - Math.exp(-dt * 5));
				v.g.userData.pose(v.k);
			}
			v.g.scale.setScalar((v.g.userData.size ?? 1) * (1 + v.hover * 0.05));
			v.g.visible = true;
			renderer.render(scene, cam);
			v.g.visible = false;
			v.ctx.clearRect(0, 0, px, px);
			v.ctx.drawImage(renderer.domElement, 0, 0);
			v.el.classList.add('live');
		}
	})();
}
