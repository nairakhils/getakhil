import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const writing = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/writing' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    // Where the post is listed on the writing page: see CATEGORIES in src/lib/posts.ts.
    category: z.enum(['science', 'computational', 'other']).default('other'),
    tags: z.array(z.string()).default([]),
    math: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { writing };
