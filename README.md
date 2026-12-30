# getakhil

Personal site. Static, built with [Astro](https://astro.build), deployed on Vercel.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # writes dist/
```

## Writing a post

Add a Markdown file to `src/content/writing/`. The file name becomes the URL.

```md
---
title: A title
description: One or two sentences. Shown in lists, RSS and link previews.
date: 2027-01-15
category: computational   # science, computational or other: the shelf on the writing page
tags: [gpu, notes]   # optional
math: true           # optional: load KaTeX for $inline$ and $$display$$ math
draft: true          # optional: visible in `npm run dev`, left out of the build
---

Body in Markdown. Code blocks are highlighted at build time.
```

Each post gets its own orbit mark, drawn from the file name (`src/lib/orbit.ts`).

A drawing goes in `src/figures/` as an SVG file and into a post as an image that stands alone in its
paragraph. The alt text becomes the caption, and the figures are numbered in order:

```md
![What the drawing shows.](figure:cache-tiles/sizes)
```

The SVG carries classes and no colours (`.ln`, `.hl`, `.t` and the rest, styled in
`src/pages/writing/[...slug].astro`), so it follows the light and dark themes.

A drawing that moves as the reader scrolls is a scene: a function of the reader's progress, from 0 to 1,
that returns one SVG. Scenes live in `src/scenes/`, and a post names one the same way:

```md
![What the drawing shows.](scroll:tempo/weno)
```

The build sets one still frame and the text of the scene's steps into the page, which is what a reader
without scripts sees. `src/scripts/scrolly.ts` pins the drawing and redraws it as the page scrolls. A
reader who asks for reduced motion gets one frame for each step, with no pinning. A new scenes file has
to be listed in `sceneFiles` in `src/lib/remark-figures.mjs`.

The writing page lists posts on three shelves, by `category`. Its tags are links to the shelves, and the
style sheet hides the other shelves while one is the target of the address. The names and notes of the
shelves are in `src/lib/posts.ts`.

## Where things live

| What | Where |
| --- | --- |
| Papers, software, bio, links | `src/data/site.ts` |
| Colours and type, light and dark | `src/styles/global.css` |
| Three-body physics: equations of motion, integrator, plates | `src/lib/threebody.ts` |
| The home page figure (pen drawing) | `src/scripts/figure.ts` |
| Tests behind the numbers quoted on the site (`npm run check:physics`) | `checks/physics.ts` |
| Benchmark of grid tiling: the same solver run whole-grid and tile by tile (`npm run bench:tiles`, needs a C compiler) | `checks/tiles.c` |
| Benchmark of cache sets: how many arrays a loop can read in step before the first-level cache runs out of room for them (`npm run bench:ways`) | `checks/ways.c` |
| Figures of the post "A grid that outgrows the cache", drawn from the saved benchmark results (`npm run figures:tiles`) | `checks/tiles.figures.mjs` |
| The three reconstructions (WENO5, PPMX, MP5) that the post "The tempo between barlines" runs in the browser | `src/lib/recon.mjs` |
| Check of those functions against the saved results of the Euler solver (`npm run check:recon`) | `checks/recon.check.mjs` |
| Still figures of that post, drawn from the saved results (`npm run figures:tempo`) | `checks/recon.figures.mjs` |
| Still figures of the post "Negative mass at the edge of a halo", drawn from the saved results (`npm run figures:halo`) | `checks/mp5.figures.mjs` |
| Drawings set into posts | `src/figures/`, `src/lib/remark-figures.mjs` |
| Drawings that move with the scroll (`kit.mjs` holds the pieces the scenes share) | `src/scenes/`, `src/scripts/scrolly.ts` |
| Side rail and footer | `src/components/` |
| Pages | `src/pages/` |

The ranges in `makePlate` and the step size (`STEP`) are quoted in the home page caption and in the post
"The figure on the front page", so change the text when you change the code.

The post "A grid that outgrows the cache" quotes numbers from `checks/*.results.json`. After a new
benchmark run, redraw the figures with `npm run figures:tiles` and update the numbers in the text.

The post "The tempo between barlines" quotes numbers from `checks/recon.results.json`, which holds the
results of an Euler solver that is not part of this repository. Its step texts, in `src/scenes/tempo.mjs`,
quote numbers that the scenes compute, so read a scene again after changing its phrase.

The post "Negative mass at the edge of a halo" works the same way: its vortex numbers are in
`checks/mp5.results.json`, from the same solver, and its scenes are in `src/scenes/halo.mjs`.
