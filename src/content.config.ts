import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

export const collections = {
	docs: defineCollection({
		loader: docsLoader(),
		schema: docsSchema({
			extend: z.object({
				// Раздел вики. Обязателен для статей в src/content/docs/wiki/.
				section: z
					.enum(['basics', 'markets', 'orders', 'risk', 'analysis', 'economy', 'why', 'psychology', 'prop'])
					.optional(),
				level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
				// Слаги связанных статей, например "wiki/risk/r-multiple".
				related: z.array(z.string()).default([]),
				// Ролик в соцсетях по теме статьи.
				video: z.string().url().optional(),
				// Первоисточники.
				sources: z.array(z.object({ title: z.string(), url: z.string().url() })).default([]),
				// Вопросы и ответы: выводятся компонентом <Faq /> и в schema.org FAQPage.
				faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
				// «Проверь себя»: answer = индекс верного варианта.
				quiz: z
					.array(z.object({ q: z.string(), options: z.array(z.string()).min(2), answer: z.number().int().min(0), why: z.string() }))
					.default([]),
			}),
		}),
	}),
};
