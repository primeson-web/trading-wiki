// Статьи и разделы вики для паспорта: собираются при сборке, новые статьи и разделы попадают сами.
import { getCollection } from 'astro:content';
import type { Article, Section } from './passport';

const ORDER = ['basics', 'markets', 'orders', 'risk', 'analysis', 'economy', 'why', 'psychology', 'prop'];
const at = (id: string) => (ORDER.indexOf(id) + 1 || 99);

export async function catalog(): Promise<{ articles: Article[]; sections: Section[]; tools: string[] }> {
	const docs = await getCollection('docs'), titles = new Map(docs.map((d) => [d.id, d.data.title]));
	const articles = docs
		.filter((d) => d.data.section && /^wiki\/[^/]+\/[^/]+$/.test(d.id))
		.map((d) => ({ id: d.id, title: d.data.title, section: d.data.section as string, quiz: d.data.quiz.length }))
		.sort((a, b) => at(a.section) - at(b.section) || a.id.localeCompare(b.id));
	return { articles, sections: [...new Set(articles.map((a) => a.section))].map((id) => ({ id, name: titles.get(`wiki/${id}`) ?? id })), tools: docs.flatMap((d) => (d.id.startsWith('tools/') ? [d.id.slice(6)] : [])) };
}
