// Предметы, снятые покадрово в Blender (tools/render). Прокрутка или курсор выбирают кадр.
// Пакет: число кадров, размеры (uint32), дальше сами webp подряд. В памяти держим только кадры рядом с текущим.
const urls = import.meta.glob<string>('../data/frames/*.bin', { query: '?url', import: 'default', eager: true });
const KEEP = 7;

class Reel {
	private blobs: Blob[] = [];
	private maps = new Map<number, ImageBitmap | null>();
	constructor(private url: string) {}
	get count() { return this.blobs.length; }
	async load() {
		const b = await (await fetch(this.url)).arrayBuffer(), d = new DataView(b), n = d.getUint32(0, true);
		let at = 4 + n * 4;
		for (let i = 0; i < n; i++) { const s = d.getUint32(4 + i * 4, true); this.blobs.push(new Blob([new Uint8Array(b, at, s)], { type: 'image/webp' })); at += s; }
	}
	/** Готовый кадр, ближайший к i. Соседние кадры готовятся заранее. */
	at(i: number): { i: number; map: ImageBitmap } | null {
		for (const [j, m] of this.maps) if (m && Math.abs(j - i) > KEEP) { m.close(); this.maps.delete(j); }
		for (let d = 0; d <= 4; d++) for (const j of d ? [i + d, i - d] : [i]) {
			if (j < 0 || j >= this.count || this.maps.has(j)) continue;
			this.maps.set(j, null);
			createImageBitmap(this.blobs[j]).then((m) => this.maps.set(j, m), () => this.maps.delete(j));
		}
		let best: { i: number; map: ImageBitmap } | null = null;
		for (const [j, map] of this.maps) if (map && (!best || Math.abs(j - i) < Math.abs(best.i - i))) best = { i: j, map };
		return best;
	}
	drop() { for (const m of this.maps.values()) m?.close(); this.maps.clear(); }
}

export function initFrames(els: HTMLElement[]) {
	const small = matchMedia('(max-width: 768px)').matches;
	const views = els.flatMap((el, i) => {
		const n = el.dataset.obj, url = urls[`../data/frames/${n}-${small ? 's' : 'l'}.bin`] ?? urls[`../data/frames/${n}.bin`];
		if (!url) return [];
		const cv = document.createElement('canvas'), v = { el, cv, ctx: cv.getContext('2d')!, reel: new Reel(url), story: el.dataset.move === 'story', seen: false, ready: false, k: -1, was: -1, tx: 0, ph: i * 1.7 };
		const hit = el.closest<HTMLElement>('a') ?? el;
		if (matchMedia('(hover: hover)').matches) {
			hit.addEventListener('pointermove', (e) => { const r = hit.getBoundingClientRect(); v.tx = (e.clientX - r.left) / r.width - 0.5; }, { passive: true });
			hit.addEventListener('pointerleave', () => { v.tx = 0; });
		}
		return [v];
	});
	const of = (el: Element) => views.find((v) => v.el === el)!;
	const soon = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { soon.unobserve(e.target); const v = of(e.target); v.reel.load().then(() => { v.ready = true; }, () => {}); } }, { rootMargin: '900px' });
	let run = 0, last = 0;
	const near = new IntersectionObserver((es) => {
		for (const e of es) { const v = of(e.target); v.seen = e.isIntersecting; if (!v.seen) { v.reel.drop(); v.was = -1; } }
		cancelAnimationFrame(run);
		if (views.some((v) => v.seen)) { last = performance.now(); run = requestAnimationFrame(frame); }
	}, { rootMargin: '80px' });
	for (const v of views) { soon.observe(v.el); near.observe(v.el); }

	function frame(now: number) {
		run = requestAnimationFrame(frame);
		const dt = Math.min(0.1, (now - last) / 1000);
		last = now;
		for (const v of views) {
			if (!v.seen || !v.ready) continue;
			const r = v.el.getBoundingClientRect(), mid = r.top + r.height / 2;
			// story: действие идёт, пока предмет поднимается к середине экрана. turn: поворот за прокруткой и курсором
			const want = Math.min(1, Math.max(0, v.story ? (innerHeight * 0.9 - mid) / (innerHeight * 0.62) : 0.5 + (0.5 - mid / innerHeight) * 0.55 + v.tx * 0.8));
			v.k = v.k < 0 ? want : v.k + (want - v.k) * (1 - Math.exp(-dt * (v.story ? 7 : 5)));
			const got = v.reel.at(Math.round(v.k * (v.reel.count - 1)));
			if (!got || got.i === v.was) continue;
			const { width: w, height: h } = got.map;
			if (v.cv.width !== w) { v.cv.width = w; v.cv.height = h; }
			v.ctx.clearRect(0, 0, w, h);
			v.ctx.drawImage(got.map, 0, 0);
			if (v.was < 0) { if (!v.cv.isConnected) v.el.append(v.cv); v.el.classList.add('live'); }
			v.was = got.i;
		}
	}
}
