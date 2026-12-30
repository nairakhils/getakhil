// Two kinds of drawing for a post, each written as a Markdown image that
// stands alone in its paragraph.
//
//   ![The caption.](figure:cache-tiles/sizes)
//
// reads src/figures/cache-tiles/sizes.svg and sets it into the page as a
// numbered figure, so the drawing can use the colours of the theme.
//
//   ![The caption.](scroll:tempo/weno)
//
// is a drawing that moves as the reader scrolls: the scene `weno` of
// src/scenes/tempo.mjs. The page built here holds one still frame of it and
// the text of its steps as a list, which is what a reader without scripts
// sees. src/scripts/scrolly.ts turns it into the moving version.
//
// Astro caches a rendered post until its Markdown changes, and a new drawing
// does not change the Markdown. So `npm run dev` and `npm run build` pass
// --force, which renders every post again.

import { readFileSync } from 'node:fs';

const figures = new URL('../figures/', import.meta.url);
const sceneFiles = {
  tempo: () => import('../scenes/tempo.mjs'),
  halo: () => import('../scenes/halo.mjs'),
};

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const caption = (count, alt) =>
  `<figcaption><span class="fig__n">Figure ${count}.</span> ${escape(alt ?? '')}</figcaption>`;

async function scrolling(name, count, alt) {
  const [file, key] = name.split('/');
  if (!sceneFiles[file]) throw new Error(`no scenes file: ${file}`);
  const scene = (await sceneFiles[file]()).scenes[key];
  if (!scene) throw new Error(`no scene: ${name}`);
  const steps = scene.steps.map((step) => `<li>${escape(step.text)}</li>`).join('');
  return (
    `<figure class="fig scrolly" data-scene="${name}" style="--screens:${scene.screens}">` +
    `<div class="scrolly__track"><div class="scrolly__pin">` +
    `<div class="fig__art scrolly__art">${scene.draw(scene.still ?? 0.5, false)}</div>` +
    `<p class="scrolly__note" hidden></p><div class="scrolly__gauge" hidden><span></span></div>` +
    `</div></div><ol class="scrolly__steps">${steps}</ol>${caption(count, alt)}</figure>`
  );
}

export default function remarkFigures() {
  return async (tree) => {
    let count = 0;
    const children = [];
    for (const node of tree.children) {
      const image = node.type === 'paragraph' && node.children.length === 1 ? node.children[0] : null;
      const kind = image?.type === 'image' ? /^(figure|scroll):(.*)$/.exec(image.url) : null;
      if (!kind) {
        children.push(node);
        continue;
      }
      count += 1;
      const name = kind[2];
      if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(name)) throw new Error(`bad figure name: ${name}`);
      if (kind[1] === 'scroll') {
        children.push({ type: 'html', value: await scrolling(name, count, image.alt) });
        continue;
      }
      const drawing = readFileSync(new URL(`${name}.svg`, figures), 'utf8').trim();
      children.push({
        type: 'html',
        value: `<figure class="fig"><div class="fig__art">${drawing}</div>${caption(count, image.alt)}</figure>`,
      });
    }
    tree.children = children;
  };
}
