// Короткие звуки сделок. По умолчанию выключены. Файлов нет: тон собирается на лету.
const KEY = 'pfx-survive-sound';
let on = false, ctx: AudioContext | null = null;
try { on = localStorage.getItem(KEY) === '1'; } catch { /* без сохранения */ }
export const soundOn = () => on;
export function toggleSound() { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* без сохранения */ } }
const NOTES = { open: [520], win: [660, 990], loss: [330, 220] };
export function ding(kind: keyof typeof NOTES) {
	if (!on) return;
	try {
		ctx ??= new AudioContext();
		ctx.resume();
		NOTES[kind].forEach((f, i) => {
			const o = ctx!.createOscillator(), v = ctx!.createGain(), t = ctx!.currentTime + i * 0.09;
			o.type = 'triangle'; o.frequency.value = f;
			v.gain.setValueAtTime(0.12, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
			o.connect(v).connect(ctx!.destination); o.start(t); o.stop(t + 0.18);
		});
	} catch { /* звук не обязателен */ }
}
