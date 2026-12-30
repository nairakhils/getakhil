import { getCollection } from 'astro:content';

/** The three shelves of the writing page, in the order they are listed. */
export const CATEGORIES = [
  { id: 'science', name: 'Science', note: 'Physics and astrophysics.' },
  { id: 'computational', name: 'Computational', note: 'Solvers, numerical methods and how fast they run.' },
  { id: 'other', name: 'Other', note: 'Everything else, this site included.' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const categoryName = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!.name;

/** Published posts, newest first. Drafts show up in `npm run dev` only. */
export async function getPosts() {
  const posts = await getCollection('writing', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}
