// Файлы для подписки. all: только важные, иначе календарь телефона завалит сотнями строк. Остальные: по валютам и по одной новости с карты рынка.
import type { APIRoute } from 'astro';
import { CURRENCIES } from '../../data/news-schedule';
import { ics, MAPPED, NEWS, seriesOf, type News } from '../../lib/news-calendar';

type Pick = (n: News) => boolean;
const files: [string, string, Pick][] = [
	['all', 'Важные новости рынка', (n) => seriesOf(n.kind).impact === 3],
	...Object.entries(CURRENCIES).map(([c, name]): [string, string, Pick] => [c.toLowerCase(), `Новости ${c}: ${name}`, (n) => seriesOf(n.kind).cur === c]),
	...MAPPED.map((id): [string, string, Pick] => [id, seriesOf(id).label, (n) => n.kind === id]),
];
export const getStaticPaths = () => files.map(([kind, name]) => ({ params: { kind }, props: { name } }));
export const GET: APIRoute = ({ params, props, site }) => {
	const page = new URL(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/`, site).href;
	const pick = files.find(([k]) => k === params.kind)![2];
	return new Response(ics(NEWS.filter(pick), page, props.name), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
};
