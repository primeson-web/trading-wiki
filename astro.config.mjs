// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// Рабочее название бренда. Меняется здесь и в src/consts.ts.
const BRAND = 'primeson fx';

export default defineConfig({
	// GitHub Pages: https://primeson-web.github.io/trading-wiki/
	// Свой домен: SITE_URL=https://домен BASE_PATH=/ (и файл public/CNAME).
	site: process.env.SITE_URL ?? 'https://primeson-web.github.io',
	base: process.env.BASE_PATH ?? '/trading-wiki',
	trailingSlash: 'always',
	integrations: [
		starlight({
			title: BRAND,
			description: 'Вики по трейдингу на русском и честный путь трейдера с нуля, у всех на виду.',
			defaultLocale: 'root',
			locales: {
				// RU в корне сайта. EN добавится как `en: { label: 'English', lang: 'en' }`.
				root: { label: 'Русский', lang: 'ru' },
			},
			lastUpdated: true,
			// Главная тёмная, поэтому и вики по умолчанию тёмная. Светлую тему читатель включает сам
			head: [{ tag: 'script', content: "try{if(localStorage.getItem('starlight-theme')===null)localStorage.setItem('starlight-theme','dark')}catch{}" }],
			routeMiddleware: './src/route-data.ts',
			customCss: ['@fontsource-variable/geologica', './src/styles/custom.css', './src/styles/article.css'],
			components: {
				Header: './src/components/Header.astro',
				MarkdownContent: './src/components/MarkdownContent.astro',
				Footer: './src/components/Footer.astro',
				PageTitle: './src/components/PageTitle.astro',
			},
			sidebar: [
				{ label: 'Начни здесь', link: '/start/' },
				{ label: 'Паспорт трейдера', link: '/passport/' },
				{
					label: 'Вики',
					items: [
						{ label: 'Основы рынка', items: [{ autogenerate: { directory: 'wiki/basics' } }] },
						{ label: 'Рынки', items: [{ autogenerate: { directory: 'wiki/markets' } }] },
						{ label: 'Ордера', items: [{ autogenerate: { directory: 'wiki/orders' } }] },
						{ label: 'Риск-менеджмент', items: [{ autogenerate: { directory: 'wiki/risk' } }] },
						{ label: 'Анализ', items: [{ autogenerate: { directory: 'wiki/analysis' } }] },
						{ label: 'Новости и экономика', items: [{ autogenerate: { directory: 'wiki/economy' } }] },
						{ label: 'Почему так', items: [{ autogenerate: { directory: 'wiki/why' } }] },
						{ label: 'Психология', items: [{ autogenerate: { directory: 'wiki/psychology' } }] },
						{ label: 'Проп-трейдинг', items: [{ autogenerate: { directory: 'wiki/prop' } }] },
					],
				},
				{ label: 'Проп-фирмы', link: '/firms/' },
				{ label: 'Инструменты', items: [{ autogenerate: { directory: 'tools' } }] },
				{ label: 'Игра «Выживи 30 сделок»', link: '/game/' },
				{ label: 'Глоссарий', link: '/glossary/' },
				{ label: 'Мой путь', link: '/track/' },
				{
					label: 'О проекте',
					items: [
						{ label: 'Об авторе', link: '/about/' },
						{ label: 'Дисклеймер', link: '/disclaimer/' },
						{ label: 'Конфиденциальность', link: '/privacy/' },
					],
				},
			],
		}),
	],
});
