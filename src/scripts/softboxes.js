import * as T from 'three';

/** Тёмная комната с яркими софтбоксами: от них бегут блики по лаку и металлу */
export function softboxes(R) {
	const room = new T.Scene();
	room.background = new T.Color('#050507');
	const panel = (w, h, color, p, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(p), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
	panel(7, 1.6, '#ffffff', 9, 0, 8, 3); panel(1.1, 8, '#8fa6e0', 8, -8, 1, 2); panel(1.1, 8, '#f2b86f', 10, 8, 0, 1);
	panel(9, 0.8, '#e07f45', 5, 0, -7, 3); panel(3.4, 3.4, '#ffffff', 2.6, -3.5, 4, 8); panel(10, 0.6, '#ffffff', 3, 0, 3, -9);
	const pm = new T.PMREMGenerator(R);
	const map = pm.fromScene(room, 0.03).texture;
	pm.dispose();
	return map;
}
