// Общие настройки качества 3D: стартовый уровень по устройству и понижение по реальному FPS.
export type Tier = 'high' | 'low';

export function initialTier(): Tier {
	const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
	const small = window.matchMedia('(max-width: 768px)').matches;
	const coarse = window.matchMedia('(pointer: coarse)').matches;
	if (small || coarse) return 'low';
	if (nav.connection?.saveData) return 'low';
	if ((nav.deviceMemory ?? 8) < 4 || (navigator.hardwareConcurrency ?? 8) <= 4) return 'low';
	return 'high';
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Следит за временем кадра; если 90 кадров подряд в среднем медленнее ~40 FPS, вызывает onSlow один раз. */
export function fpsGuard(onSlow: () => void) {
	let acc = 0, n = 0, fired = false, skip = 30;
	return (dt: number) => {
		if (fired) return;
		if (skip > 0) { skip--; return; }
		acc += dt; n++;
		if (n >= 90) {
			if (acc / n > 0.025) { fired = true; onSlow(); }
			acc = 0; n = 0;
		}
	};
}

export function maxDpr(tier: Tier) {
	return Math.min(window.devicePixelRatio || 1, tier === 'high' ? 2 : 1.25);
}
