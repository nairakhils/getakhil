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
tags: [gpu, notes]   # optional
math: true           # optional: load KaTeX for $inline$ and $$display$$ math
draft: true          # optional: visible in `npm run dev`, left out of the build
---

Body in Markdown. Code blocks are highlighted at build time.
```

Each post gets its own orbit mark, drawn from the file name (`src/lib/orbit.ts`).

## Where things live

| What | Where |
| --- | --- |
| Papers, software, bio, links | `src/data/site.ts` |
| Colours and type, light and dark | `src/styles/global.css` |
| Three-body physics: equations of motion, integrator, plates | `src/lib/threebody.ts` |
| The home page figure (pen drawing) | `src/scripts/figure.ts` |
| Tests behind the numbers quoted on the site (`npm run check:physics`) | `checks/physics.ts` |
| Side rail and footer | `src/components/` |
| Pages | `src/pages/` |

The ranges in `makePlate` and the step size (`STEP`) are quoted in the home page caption and in the post
"The figure on the front page", so change the text when you change the code.
