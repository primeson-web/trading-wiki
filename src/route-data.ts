import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { ownLook } from './lib/page-look';

export const SECTION_NAMES: Record<string, string> = {
	basics: 'Основы рынка',
	markets: 'Рынки',
	orders: 'Ордера',
	risk: 'Риск-менеджмент',
	analysis: 'Анализ',
	economy: 'Новости и экономика',
	why: 'Почему так',
	psychology: 'Психология',
	prop: 'Проп-трейдинг',
};

// OG-картинка и schema.org для каждой страницы вики.
export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	const { entry, head } = route;
	const site = context.site ?? new URL(context.url.origin);
	const B = import.meta.env.BASE_URL.replace(/\/$/, '');
	const id = entry.id || 'index';
	if (id === '404') return;
	// У страниц фирм общая картинка.
	const og = new URL(B + `/og/${id.startsWith('firms/') ? 'firms' : id.replaceAll('/', '--')}.png`, site).href;

	for (const prop of ['og:image', 'twitter:image']) {
		const i = head.findIndex((h) => h.attrs?.property === prop || h.attrs?.name === prop);
		if (i !== -1) head.splice(i, 1);
	}
	head.push({ tag: 'meta', attrs: { property: 'og:image', content: og } });
	head.push({ tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } });
	head.push({ tag: 'meta', attrs: { property: 'og:image:height', content: '630' } });
	head.push({ tag: 'meta', attrs: { name: 'twitter:image', content: og } });

	if (ownLook(entry)) {
		// У статей свой вид: меню открывается из шапки, содержание рисует MarkdownContent.astro
		route.hasSidebar = false;
		route.toc = undefined;
	}
	// «Обзор раздела» в ссылках «дальше» и «назад» ничего не говорит, пишем название раздела
	for (const link of [route.pagination.prev, route.pagination.next]) {
		const sec = link?.href.match(/\/wiki\/([^/]+)\/$/)?.[1];
		if (link && sec) link.label = SECTION_NAMES[sec] ?? link.label;
	}

	const pageUrl = new URL(context.url.pathname, site).href;
	const graph: object[] = [];
	if (entry.data.section) {
		graph.push({
			'@type': 'Article',
			headline: entry.data.title,
			description: entry.data.description,
			inLanguage: 'ru',
			url: pageUrl,
			image: og,
			dateModified: route.lastUpdated?.toISOString(),
			author: { '@type': 'Person', name: 'Ярослав' },
		});
		graph.push({
			'@type': 'BreadcrumbList',
			itemListElement: [
				{ '@type': 'ListItem', position: 1, name: 'Вики', item: new URL(B + '/wiki/basics/', site).href },
				{ '@type': 'ListItem', position: 2, name: SECTION_NAMES[entry.data.section], item: new URL(B + `/wiki/${entry.data.section}/`, site).href },
				{ '@type': 'ListItem', position: 3, name: entry.data.title, item: pageUrl },
			],
		});
	}
	const faq = entry.data.faq ?? [];
	if (faq.length > 0) {
		graph.push({
			'@type': 'FAQPage',
			mainEntity: faq.map((f) => ({
				'@type': 'Question',
				name: f.q,
				acceptedAnswer: { '@type': 'Answer', text: f.a },
			})),
		});
	}
	if (graph.length > 0) {
		head.push({
			tag: 'script',
			attrs: { type: 'application/ld+json' },
			content: JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }),
		});
	}
});
