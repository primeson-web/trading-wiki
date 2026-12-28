// Файлы для подписки: /calendar/all.ics и по одному на каждую новость.
import type { APIRoute } from 'astro';
import { ics, NEWS, SERIES } from '../../lib/news-calendar';

export const getStaticPaths = () => [{ params: { kind: 'all' }, props: { name: 'Новости рынка' } }, ...SERIES.map((s) => ({ params: { kind: s.id }, props: { name: s.label } }))];
export const GET: APIRoute = ({ params, props, site }) => {
	const page = new URL(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/`, site).href;
	return new Response(ics(NEWS.filter((n) => params.kind === 'all' || n.kind === params.kind), page, props.name), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
};
