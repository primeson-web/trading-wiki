// Запуск 3D без замирания страницы: шейдеры собираются в фоне, тяжёлые шаги идут по одному.
/** Отдаёт странице управление между шагами, чтобы она отвечала на палец */
export const breathe = () => new Promise((ok) => setTimeout(ok));

/** Картинка для камня: загрузить, распаковать вне основного потока и отдать видеокарте до первого кадра */
export async function upload(gl, tex, loaded) {
	await loaded; await tex.image?.decode?.().catch(() => {});
	await breathe(); if (tex.image) gl.initTexture(tex);
	await breathe();
}

/** Собирает шейдеры заранее. jobs: [[сцена, камера], …]. Первый кадр после этого рисуется сразу */
export async function warm(gl, jobs) {
	gl.debug.checkShaderErrors = import.meta.env?.DEV ?? false; // проверка ошибок заставляет ждать сборку каждого шейдера
	const wait = [];
	for (const [scene, cam] of jobs) { wait.push(gl.compileAsync(scene, cam)); await breathe(); }
	await Promise.all(wait);
}
