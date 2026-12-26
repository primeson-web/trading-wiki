// Кадры предметов для tools/objects.mjs. На сайт не попадает.
import * as THREE from 'three';
import { build, objectCamera, studio, NAMES, REST } from './models';

export function posters(size: number): [string, string][] {
	const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
	r.setSize(size, size);
	const scene = new THREE.Scene();
	studio(r, scene);
	const cam = objectCamera();
	return NAMES.map((n) => {
		const g = build(n);
		g.rotation.set(REST.x, REST.y, 0);
		scene.add(g);
		r.render(scene, cam);
		const url = r.domElement.toDataURL('image/png');
		scene.remove(g);
		return [n, url];
	});
}
