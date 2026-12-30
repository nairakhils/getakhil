---
title: A grid that outgrows the cache
description: A fluid solver spends more time on each cell as its grid grows. I measure the extra time, cut the grid into tiles to recover it, and describe a layout of the arrays that hid the result at first.
date: 2026-12-29
category: computational
tags: [performance, simulations]
math: true
draft: false
---

A grid code does the same arithmetic on every cell, so the time it spends on one cell should not depend on how many cells there are. I measured that time with a small fluid solver on one core of an Apple M4, and it does depend on the size of the grid: advancing one cell by one time step takes 4.9 nanoseconds on a grid of 64 by 64 cells and 6.6 on a grid of 2048 by 2048. The arithmetic has not changed, so I put the extra time down to memory, because the large grid no longer fits in the processor's caches.

Cutting the grid into tiles, and finishing each tile before starting the next, brings the cost at 2048 by 2048 down to 5.6 nanoseconds on one core, and from 5.0 to 2.2 on four cores. Before I could trust those numbers I had to find a problem with the layout of my arrays in memory, which cost more time than the tiles saved. The last section is about that.

## The solver

The program solves the Euler equations of gas dynamics in two dimensions on a square grid with periodic edges. Each cell stores the density, the two components of the momentum and the energy. The scheme is first order, with Rusanov fluxes and a forward Euler step, which is about the simplest scheme that still has the structure of a production code. One time step is four sweeps over the grid:

1. From the four stored numbers, compute the velocity, pressure and sound speed of each cell.
2. Compute the flux through each face that points along *x*.
3. Compute the flux through each face that points along *y*.
4. Set each cell to its old state minus the difference of the fluxes through its faces, times the ratio of the time step to the cell size.

Sweeps 1 to 3 fill twelve temporary arrays that sweep 4 reads (Figure 1). Counting the state before and after the step, a step touches twenty arrays, each as large as the grid, and at 2048 by 2048 cells they add up to 641 MB.

![Arrays used in one time step. Each sheet is one array as large as the grid. Sweep 1 reads the state and writes the velocity, pressure and sound speed. Sweeps 2 and 3 read the state and those three quantities and write the fluxes. Sweep 4 reads the state and the fluxes and writes the new state. The twelve highlighted arrays are temporary.](figure:cache-tiles/arrays)

Before timing anything I checked that the program gets the right answer. It carries a density wave across the grid and compares the result with the exact solution. The error falls by a factor of 1.94 between 128 by 128 and 256 by 256 cells, close to the factor of 2 that a first-order scheme should give, and the total mass, momentum and energy change by less than one part in $10^{15}$.

## The caches

Main memory is slow, so a processor keeps recently used memory in caches. Each performance core of the M4 has a first-level cache of 128 KB, and the four of them share a second-level cache of 16 MB. To see what each level costs I timed a loop in which every read has to wait for the one before it. A read takes 1.9 nanoseconds when the data is in the first-level cache and about 5.5 when it has to come from the second.

The twenty arrays of the large grid are 40 times the size of the second-level cache (Figure 2), and the solver without tiles goes through them in about the worst possible order. Sweep 1 writes the pressure of a cell, and sweep 2 does not read it until sweep 1 has written the rest of the grid, another 128 MB of numbers. By then the pressure has left both caches and has to come back from main memory. The same is true of every number that one sweep writes and a later sweep reads (Figure 3).

![Memory sizes drawn to scale by area. The large square is everything read and written in one step on a grid of 2048 by 2048 cells. The squares in its corner are the second-level cache, the temporary arrays for one tile of 16 rows (highlighted) and the first-level cache (the black dot).](figure:cache-tiles/sizes)

![Position in the grid against time, not to scale. Without tiles, each of the four sweeps crosses the whole grid, and the two dots mark one cell being written in sweep 1 and read in sweep 2. With tiles, the solver finishes all four sweeps on one tile (highlighted) before moving to the next.](figure:cache-tiles/orders)

So the time per cell goes up with the grid. It is 4.9 nanoseconds at 64 by 64 cells and 5.3 at 256 by 256, where the arrays still fit in the second-level cache, then 5.6 at 512 by 512, where they do not, and 6.6 at 2048 by 2048. That is a penalty of only 36 percent. I think it is this small because the processor fetches memory ahead of a loop that reads its arrays in order, which hides most of the wait.

## Tiles

With tiles, I cut the grid into rectangles and run all four sweeps on one rectangle before moving to the next (Figure 3). The temporary arrays then only have to hold one tile, and because every tile reuses them they stay in the cache. The state arrays still cover the whole grid, but each part of the state now comes into the cache once in a step instead of once in every sweep.

I cannot update a tile from its own cells alone, because the flux through a face on its edge depends on the cell on the other side. So sweep 1 runs on the tile and on a ring of cells around it (Figure 4), and two neighbouring tiles both compute the ring they share. That extra arithmetic is why the smallest tiles lose. With tiles one row high, sweep 1 covers three rows to update one, and a cell costs 8.1 nanoseconds, more than the 6.6 without tiles.

![A grid divided into tiles, drawn with 24 cells on a side. To update the highlighted tile, the solver reads the cells inside the dashed line, which are the tile itself and one ring around it. I tested square tiles and tiles of whole rows.](figure:cache-tiles/tiles)

Tiles should not change the answer at all. The program does the same operations on each cell in the same order, so the final state ought to be identical to the last bit, whatever the tile and however many threads. To check, the program hashes the final state of every run, and all the hashes matched.

With tiles of 16 rows, the time per cell stays between 4.8 and 5.6 nanoseconds all the way from 64 by 64 cells to 4096 by 4096 (Figure 5), and without tiles it climbs to 6.6.

![Time per cell for one step on one core, against the size of the grid. Open circles are runs without tiles and the highlighted line is the same solver with tiles of 16 whole rows. At the dashed line the twenty arrays used in a step are as large as the second-level cache.](figure:cache-tiles/grid)

The height of the tiles matters (Figure 6). On the grid of 2048 by 2048 cells and one core, the cost falls from 8.1 nanoseconds for tiles of one row to 5.6 for tiles of 8 to 32 rows, which is 1.19 times faster than no tiles. At 64 rows the temporary arrays of a tile reach 12 MB and the cost starts to rise again. Square tiles do about as well when they are small, 5.7 nanoseconds at 16 by 16 cells. At 256 by 256 cells they cost 12.0, almost twice the cost with no tiles, and I have not found out why.

![Time per cell for one step on a grid of 2048 by 2048 cells, against the height of the tiles, which span whole rows. Open circles are one core and the highlighted line is four cores. Each dashed line is the cost without tiles for the same number of cores.](figure:cache-tiles/height)

## Four cores

A production run uses every core, so I repeated the test with four threads, each working on a quarter of the grid. Without tiles the four cores take 5.0 nanoseconds a cell against 6.6 for one core, which is only 1.3 times faster for four times the cores. With tiles of 4 rows they take 2.2 nanoseconds (Figure 6), 2.3 times faster than four cores without tiles and 3.1 times faster than one core.

My reading is that without tiles the four cores spend most of their time waiting on the same memory, and tiles remove most of that wait. The best tile is also smaller than on one core, 4 rows against 16, and the shared cache would account for that. Four tiles of 4 rows need 3.8 MB of temporary arrays between them, but four tiles of 32 rows need 25 MB, more than the 16 MB of the second-level cache, and at that size the cost is back up to 4.1 nanoseconds.

All of this was measured on a laptop with other programs open. Repeated runs agree to about 2 percent on one core and about 15 percent on four.

## A row of 16 KB

None of the numbers above are from my first runs, because my first runs did not agree with each other. On a grid of 2000 cells on a side square tiles helped, at 2048 they were slower than no tiles at all, and at 2046 everything was slow. I could not see how the number of cells could do that, so I tried to separate it from the way the arrays sit in memory. I kept the grid at 2000 by 2000 cells and padded each row with unused numbers.

The cost turned out not to depend on the length of a row, except when a row holds 2048 numbers, which is 16 KB (Figure 7). At that length the cost with tiles goes from 5.9 to 10.5 nanoseconds, and making the row one number longer or shorter brings it back down.

![Time per cell for one step against the length of a row. The grid has 2000 by 2000 cells and its fields are stored end to end in memory. Open circles are runs without tiles and the highlighted line is tiles of 16 rows. Square tiles of 16 by 16 cells follow the same line.](figure:cache-tiles/rows)

I traced that length to the first-level cache. A line of memory cannot go just anywhere in the cache. The low bits of its address fix which row of the cache it belongs to, and a row has room for only a few lines. To measure both the spacing and the room, I wrote a second program that reads several arrays in step (Figure 8). My first version of it showed nothing, because the processor could start each read before the one before it had finished, and the slowdown appeared only once I made every read wait for the previous one.

With the arrays 16 KB apart, eight of them cost 2.3 nanoseconds a read and nine cost 5.1, but with the arrays 17 KB apart nine cost 1.9. I also read twelve arrays at every spacing from 1 to 48 KB in steps of 1 KB, and the only slow spacings were 16, 32 and 48 KB. I conclude that lines a multiple of 16 KB apart land in the same row, and that a row holds 8 of them.

![Left: nine arrays that start 16 KB apart. The lines at the same offset in each array map to one row of the cache, which has 8 places. Right: time per read against the number of arrays read in step. Open circles are arrays 16 KB apart and the highlighted line is arrays 17 KB apart.](figure:cache-tiles/places)

This is what happened in my first runs. The four fields of the state lay end to end in memory, so with rows of 16 KB a cell and the cells above and below it sat a multiple of 16 KB apart in every field. Sweep 3 reads two rows of each field at once, which makes eight rows of the state plus several rows of temporary arrays, all of which need the same 8 places.

I have not counted cache misses inside the solver itself. My evidence is indirect: the solver is slow in the layouts that put more than eight of its arrays in one row of the cache, and fast in the others.

To fix it I shifted the fields, so that each one starts 1 KB further into a 4 KB block than the one before. With the fields shifted, grids of 2000 and 2048 cells on a side cost the same: 6.7 and 6.6 nanoseconds without tiles, and 5.5 and 5.7 with square tiles of 16 by 16 cells. Every number outside this section was measured with the shifted layout.

Powers of two are the sizes I test first, and they are also the sizes at which arrays line up like this. If I had tested only 2048 cells, I would have concluded that square tiles do not work.

## Summary

On this laptop tiles make the solver 1.2 times faster on one core and 2.3 times faster on four. The gain is larger when cores share memory, so I would expect it to be larger again on a compute node with tens of cores, but I have not measured one. The collision between arrays cost a factor of 1.8, which is more than tiles gain on one core, and it took a second program to find.

The solver is a single C file of about 870 lines, [`tiles.c`](https://github.com/nairakhils/getakhil/blob/master/checks/tiles.c), and the cache test is [`ways.c`](https://github.com/nairakhils/getakhil/blob/master/checks/ways.c). `npm run bench:tiles` and `npm run bench:ways` run them. The numbers quoted here are in the [result files](https://github.com/nairakhils/getakhil/tree/master/checks) next to the code, and [`tiles.figures.mjs`](https://github.com/nairakhils/getakhil/blob/master/checks/tiles.figures.mjs) draws the charts from them.
