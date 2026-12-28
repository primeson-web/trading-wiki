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

/** Телефон или планшет: здесь важны заряд и нагрев */
export const touchy = () => window.matchMedia('(pointer: coarse)').matches;

/** Следит за временем кадра. Медленно: set(доля) просит рисовать мельче, не больше двух раз.
 *  Если мельче не стало быстрее, возвращает чёткость и больше не трогает: в режиме энергосбережения
 *  айфон сам держит 30 кадров, и размер картинки тут ни при чём. */
export function tuner(set: (share: number) => void, cut = 0.7) {
	let share = 1, tries = 2, before = 0, sum = 0, n = 0, skip = 15, off = false;
	return (raw: number) => {
		if (off || raw > 0.5) return;
		if (skip > 0) { skip--; return; }
		sum += raw;
		if (++n < 45) return;
		const avg = sum / n; sum = n = 0;
		if (before && avg > before * 0.92) { off = true; share /= cut; set(share); return; }
		if (avg <= 0.022) { before = 0; return; }
		if (!tries) { off = true; return; }
		before = avg; tries--; skip = 10; share *= cut; set(share);
	};
}

export function maxDpr(tier: Tier) {
	return Math.min(window.devicePixelRatio || 1, tier === 'high' ? 2 : 1.25);
}
