// A Markdown image whose address starts with `figure:` becomes a numbered
// figure with the drawing set into the page, so the drawing can use the
// colours of the theme:
//
//   ![The caption.](figure:cache-tiles/sizes)
//
// reads src/figures/cache-tiles/sizes.svg. The image has to stand alone in
// its paragraph.
//
// Astro caches a rendered post until its Markdown changes, and a new drawing
// does not change the Markdown. So `npm run dev` and `npm run build` pass
// --force, which renders every post again.

import { readFileSync } from 'node:fs';

const figures = new URL('../figures/', import.meta.url);

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default function remarkFigures() {
  return (tree) => {
    let count = 0;
    tree.children = tree.children.map((node) => {
      const image = node.type === 'paragraph' && node.children.length === 1 ? node.children[0] : null;
      if (!image || image.type !== 'image' || !image.url.startsWith('figure:')) return node;
      count += 1;
      const name = image.url.slice('figure:'.length);
      if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(name)) throw new Error(`bad figure name: ${name}`);
      const drawing = readFileSync(new URL(`${name}.svg`, figures), 'utf8').trim();
      return {
        type: 'html',
        value:
          `<figure class="fig"><div class="fig__art">${drawing}</div>` +
          `<figcaption><span class="fig__n">Figure ${count}.</span> ${escape(image.alt ?? '')}</figcaption></figure>`,
      };
    });
  };
}
