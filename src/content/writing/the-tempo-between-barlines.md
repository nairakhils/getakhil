---
title: The tempo between barlines
description: A stopwatch pressed at every barline gives the length of each bar and not the pace at any barline. A fluid solver has the same problem at every cell edge. I draw three ways out of it, WENO5, PPMX and MP5, and then measure them on the Euler equations.
date: 2026-12-30
category: computational
tags: [numerical methods, simulations]
math: true
draft: false
---

Sit beside a pianist with a stopwatch and press the lap button every time the music crosses a barline. When the piece ends you have a column of lap times, one for each bar.

Then somebody asks how fast the music was going at one particular barline, and you cannot read the answer off the column. A lap is an average over a whole bar, and neither of the two laps beside a barline gives the pace at the barline itself.

I meet this problem in every cell of a fluid simulation, at every time step. A finite-volume solver stores the average density of each cell, along with the average momentum and energy, and the gas that flows between two cells depends on the values at the edge they share. Getting edge values out of averages is called reconstruction.

I took three well-known ways of doing it, WENO5, PPMX and MP5, and drew what each one does with the stopwatch. Then I ran all three in the same solver for the Euler equations.

## A stopwatch at every barline

Count position in the score in bars and write the pace as $p(x)$, in seconds per bar. A larger $p$ is slower music. A pianist who slows down and then recovers draws a hump in $p$, and I will call the highest point of a hump a top. The length of bar $i$ is

$$
D_i = \int_{i-1}^{i} p(x)\,dx ,
$$

which makes a lap the average of the pace over its bar. A cell average in a solver is the same integral with density in place of pace, divided by the width of the cell, which is 1 here.

I start with the running total on the stopwatch. Let $T(x)$ be the time that has passed when the music reaches position $x$. The pace is the slope of $T$, $p = dT/dx$, and the stopwatch gives $T$ exactly at every barline and nowhere else. So I draw a smooth curve through the readings and take its slope. Take the five bars around a barline, number them 1 to 5, and put the barline between bars 3 and 4. Five bars have six barlines, exactly one polynomial of fifth degree passes through six readings, and its slope at the barline is

$$
p_{3|4} = \frac{2D_1 - 13D_2 + 47D_3 + 27D_4 - 3D_5}{60}.
$$

![Stopwatch readings and the pace at a barline. Left: the readings at the six barlines around five bars (circles) and the polynomial of fifth degree through them. The straight line touches the curve at the barline after bar 3. Right: the lengths of the five bars, which are the differences of the readings, and the slope of the curve on the left. The highlighted circle is the estimate of the pace at the barline.](figure:tempo/clock)

The slope of that polynomial is a curve of fourth degree, and it is the only curve of that degree whose averages over the five bars equal the five laps. I will call its value at the barline the five-bar estimate.

The estimate is lopsided, with three bars before the barline and two after. A solver makes a second estimate from the mirror image, with two cells before the edge and three after. The first is its value for the left side of the edge and the second for the right side. Where the gas is smooth the two nearly agree. At a jump they differ, and a separate piece of the solver, the Riemann solver, turns the pair into a flux, which is the rate at which mass, momentum and energy cross the edge. I did not touch that piece, and all the drawings are of the left estimate.

![Five bars and the barline after the third. Scroll to move through the drawing. The thick strokes are the bar lengths, the curve is the fit to five of them, and the circle on the barline is the estimate. The curve has the same average as each stroke over its bar, so it need not cross a stroke at its middle.](scroll:tempo/estimate)

On a smooth phrase the five-bar estimate is good to a hundredth of a second. Then a sudden change of tempo moves into the five bars and the fit starts to swing. Two of the five coefficients are negative, so bars on the far side of a change push the estimate past the bars on the near side. Put a change of size $J$ one bar before the barline. Bars 1 and 2 enter with the coefficients $2/60$ and $-13/60$, and the estimate lands $11J/60$ beyond the new tempo, which is 18 percent of the change. In the drawing that is a pace of 1.84 seconds in a stretch where no bar is shorter than 2.00. In a gas an overshoot of that size can make a density or a pressure negative, and then the solver stops.

People have been repairing this overshoot for four decades. The three repairs I compare stay close to a high-order estimate where the music is smooth and suppress the overshoot at a change. WENO5 changes which bars are used. MP5 changes the answer. PPMX changes the shape of the curve inside the bar.

## Three small curves: WENO5

WENO5, in the form that Jiang and Shu gave it in 1996, fits three curves through three bars each in place of one curve through five. Curve A matches bars 1 to 3, B matches bars 2 to 4 and C matches bars 3 to 5, and each gives its own value at the barline. Blend the three values with the weights 1/10, 6/10 and 3/10 and you get the five-bar estimate back, exactly. The scheme starts from those weights and marks each one down by the roughness of its curve,

$$
w_k \propto \frac{d_k}{(\epsilon + \beta_k)^2}, \qquad d = \left(\tfrac{1}{10},\ \tfrac{6}{10},\ \tfrac{3}{10}\right),
$$

and then divides the three by their sum. The roughness $\beta_k$ adds the squares of the first and second derivatives of curve $k$, integrated over bar 3, and $\epsilon = 10^{-6}$ keeps the division finite.

![WENO5 at a change of tempo. Scroll to move the change through the five bars. The three curves A, B and C are fitted to three bars each, and each is drawn thick inside bar 3, where its roughness is computed. The small circles are their values at the barline, and the highlighted circle is the blend. The sliders on the right are the three weights, with ticks at 1/10, 6/10 and 3/10.](scroll:tempo/weno)

A curve that crosses the change ends up with a weight near zero, so the blend stays close to one tempo unless the change lies inside bar 3.

The sliders are touchy on smooth music too. The first phrase I tried was a gentle slowing that recovers, and the three weights sat at 0.06, 0.86 and 0.07, nowhere near the ticks, because whichever curve is flattest takes the weight. On the even slowing in the drawing they stay within a tenth of the ticks. When the weights move away from the ticks, the blend usually moves away from the five-bar estimate too.

## An estimate and a band: MP5

Suresh and Huynh (1997) took a different route. In MP5 they keep the five-bar estimate, with no weights, and compare it with an interval built from the same five bars. The result is the median of three numbers: the estimate and the two ends of the interval. Inside the interval the median is the estimate. Outside it the median is the nearer end.

The interval starts as the range from $D_3$ to $D_3 + \mathrm{minmod}\,(D_4 - D_3,\ 4(D_3 - D_2))$, where minmod is zero if its two arguments differ in sign and otherwise the one of smaller size. The estimate may then go no further than bar 4, and no further than four times the step from bar 2 to bar 3.

Left like that, the interval would cut the top off every smooth phrase, because at a top the true pace is above both neighbouring bars. So the scheme also computes the second difference $D_{i-1} - 2D_i + D_{i+1}$ at bar 3 and at its neighbours. It approximates the second derivative of the pace, and I call it the bend of the bars: negative at a top and positive at a bottom. Where the bends at neighbouring bars have the same sign, the scheme widens the interval by an amount set by the one of smaller size. I have shortened the rule here. The full one combines several bounds of this kind, and it is in the paper.

![MP5 at a broad top, a narrow top and a change of tempo. Scroll to move them past the barline. The open circle is the five-bar estimate, the highlighted band is the interval of allowed values, and the filled dot is the result. The thin curve is the fit to the five bars.](scroll:tempo/mp)

On music that is smooth and spread over enough bars, MP5 returns the five-bar estimate unchanged. A top two bars wide does get clipped a little. Around it the bends of neighbouring bars have opposite signs, which is also what they do around a sudden change, and from five bars the two cases look alike.

## A parabola in every bar: PPMX

The oldest of the three ideas is from 1984. In PPM, the piecewise parabolic method, Colella and Woodward draw a curve inside every bar. They first estimate the pace at each barline from two bars on either side,

$$
p_{3|4} = \frac{7(D_3 + D_4) - (D_2 + D_5)}{12},
$$

which is the slope of the polynomial of fourth degree through five readings. It differs from the five-bar estimate by $(D_1 - 4D_2 + 6D_3 - 4D_4 + D_5)/30$, so the two agree whenever the pace is a cubic across the five bars.

A bar then has three numbers: the pace $L$ at its left end, the pace $R$ at its right end and its length $D$. One parabola has those two end values and that average, and its bend is $6(L + R - 2D)$. Join the two ends with a straight line. If that line would make the bar shorter than its measured length, the parabola bows upward to make up the time.

The limiter of 1984 let no parabola rise above both of its ends or fall below both. That removes the overshoot at a change. It also flattens the bar at the top of every smooth phrase, and it does so again on every time step. Twenty-four years later Colella and Sekora (2008) revised the limiter so that it flattens smooth tops less. PPMX is PPM with their limiter and the constants of McCorquodale and Colella (2011). It applies a similar comparison to each barline value first. Then, in a bar that holds a top or a bottom, it compares the bend of the parabola with the bends of the bars at that bar and at its two neighbours. If all four have the same sign, the parabola keeps its own bend up to a limit of 1.25 times the smallest in size of the three. If they do not, the bar is drawn flat.

![PPMX at a broad top, a narrow top and a change of tempo. Scroll to move them through the bars. Each bar holds one parabola, and the dots are its values at the two barlines. The panel on the right repeats the marked bar with its height stretched, with the parabola before any limiter (dotted), after the limiter of 1984 (dashed) and after the limiter of PPMX (solid).](scroll:tempo/ppm)

Inside one bar the difference between the two limiters is too small to see at the scale of the bars, so the panel on the right repeats the marked bar with its height stretched. PPMX keeps about half the bend of a top six bars wide and a quarter at most of a top two bars wide.

## Once around the ring

I then used the same three functions to move a phrase along. The stopwatch has no part in this step, and the pace now stands in for a density. Keep the barlines fixed and slide the pattern of paces to the right by a fraction $c$ of a bar. Each bar gains what crosses its left barline and loses what crosses its right one,

$$
D_i \leftarrow D_i - c\,\big(p_{i|i+1} - p_{i-1|i}\big),
$$

with the pace at each barline supplied by one of the schemes. A shape that moves at a constant speed and should not change is the simplest fluid problem I know. I take steps of $c = 0.4$ with the third-order time stepping of the solver below.

![A sudden change and a smooth top carried around a ring of 80 bars by WENO5 (dashed), PPMX (dotted) and MP5 (solid). Scroll to add distance. Both panels move with the phrase, so the grey steps are the exact answer at every distance. The numbers under each panel are the width of the change and the height of the top that remains.](scroll:tempo/race)

## Then in a gas

The stopwatch covers reconstruction and nothing else. For the rest I put the three schemes into one finite-volume solver for the Euler equations of an ideal gas with $\gamma = 1.4$. The solver reconstructs density, velocity and pressure one at a time. It computes one HLLE flux (Einfeldt 1988) at each face and steps in time with the third-order Runge-Kutta method of Shu and Osher (1988). Between runs I changed the reconstruction and nothing else. The three agreed where the gas was smooth over many cells, and on anything a few cells wide they did not.

### A wave of density

The first test is the ring again, in a gas. A sine wave of density, with an amplitude of 0.2 around a mean of 1, is carried along by a gas with a uniform velocity of 1 and a uniform pressure of 0.4. The speed of sound stays below 0.84 everywhere, so the flow is supersonic, the HLLE flux takes its value from the upstream side alone, and the density moves as the bars did. The box has 480 cells and holds a whole number of waves. After the wave has crossed the box once, I take the Fourier component of the density at the wavelength of the wave. Its size gives the height that is left and its phase gives the position. The time step is a quarter of the one I use in the other tests, so the error comes mostly from the reconstruction.

![A density wave after it has crossed 480 cells. Left: the fraction of its height that is left, against the number of cells in one wavelength. Right: how many cells it has fallen behind, shown where more than a tenth of the height is left. Dashed: WENO5. Dotted: PPMX. Solid: MP5.](figure:tempo/response)

At 16 cells per wavelength WENO5 keeps 86 percent of the height, MP5 97 and PPMX 99.9. At 12 cells the three keep 47, 86 and 88 percent, and at 10 cells 14, 64 and 46 percent. At 8 cells MP5 keeps 20 percent and the other two under 2.

By height alone PPMX is ahead down to 12 cells. Its two estimates at an edge, one from each side, are the same number wherever its limiter is idle, so the flux has no damping of its own. The right-hand panel shows what that costs. The centred estimate carries short waves too slowly, and at 16 cells per wavelength the PPMX wave is 0.37 of a cell behind, against 0.09 for WENO5 and 0.01 for MP5. At 12 cells it is 0.8 of a cell behind. Below 12 cells the limiter flattens the tops and the height falls faster than with MP5.

MP5 behaves here as the five-bar estimate with nothing added, and that can be checked by hand. To leading order in the ratio of the cell to the wavelength, a wave of 16 cells should keep a fraction $\exp[-480\,(2\pi/16)^6/60] = 0.971$ of its height over 480 cells, and I measured 0.972.

The same wave, with one wavelength across the box, gives the order of each scheme. I refined the grid from 16 to 256 cells and shrank the time step faster than the cells, so that the third-order time stepping would not set the order. With this test I found a mistake of mine. My first PPMX gave powers of 3.56, 3.76, 3.87 and 3.94 from each grid to the next, creeping towards 4 without arriving. I had applied the factor of 1.25 to the wrong bend. With that fixed the powers are 3.95, 3.99, 4.00 and 4.00, and every PPMX number on this page comes from the fixed version.

For WENO5 and MP5 the error falls as the power 5.0 of the cell size, and for PPMX as the power 4.0. At 64 cells the mean absolute error in the cell averages of density is $8.5\times10^{-7}$ for WENO5, $2.5\times10^{-6}$ for PPMX and $1.2\times10^{-7}$ for MP5. WENO5 and MP5 have the same order, and the factor of 7 between them is the cost of weights that sit off the ticks.

### A shock tube

The shock tube of Sod (1978) starts with gas at rest on 200 cells, with a density of 1 and a pressure of 1 on the left and 0.125 and 0.1 on the right. By time 0.2 it holds a shock and, behind it, a contact, which is a jump in density that moves with the gas.

![Density across the contact (left jump) and the shock (right jump) of the shock tube at time 0.2. Dots: cell averages. Thin line: the exact solution. The labels give the number of cells over which each jump is spread, counted between 5 and 95 percent of its height.](figure:tempo/sod)

WENO5 spreads the contact over 5 cells and the shock over 3. PPMX and MP5 spread them over 4 and 2. The mean absolute error in density is $2.5\times10^{-3}$ for WENO5, $2.0\times10^{-3}$ for PPMX and $1.5\times10^{-3}$ for MP5. None of the three overshoots by more than $6\times10^{-5}$ beyond the two starting densities.

### A shock that meets a wave

In the test of Shu and Osher (1989) a shock at Mach 3 runs into gas whose density varies as a sine. The shock squeezes the waves it passes, and behind it they are only a few cells long on a grid of 200 cells. The reference is MP5 on 6400 cells, averaged down to the coarse grid.

![Density behind the shock in the test of Shu and Osher at time 1.8. Dots: 200 cells across the whole domain, of which this stretch shows 45. Thin line: the reference. Each panel gives the swing of the short waves, from lowest to highest density, as a fraction of the reference swing.](figure:tempo/shu)

On 200 cells WENO5 keeps 33 percent of the swing of the short waves, PPMX 34 and MP5 48. On 400 cells the three keep 92, 87 and 94 percent. On the finer grid PPMX keeps the smallest swing of the three.

### A vortex in two dimensions

A vortex with no entropy gradient (Yee, Sandham and Djomehri 1999) sits in a uniform flow that carries it along the diagonal of a periodic box 10 units wide. The flow is smooth and two-dimensional, and the exact solution returns to the start after every trip. The grid has 48 by 48 cells, and 12 of them span the core, where the density is below 0.9.

![Lines of equal density in the vortex at the start and after 20 trips across the box, on 48 by 48 cells. The faint lines in the three panels on the right repeat the start. Under each panel: the depth of the density minimum as a fraction of the starting depth, and the distance of the vortex from where it should be.](figure:tempo/vortex)

After 20 trips the WENO5 vortex has 79 percent of its depth, the MP5 vortex 91 and the PPMX vortex 99. By depth the PPMX vortex has hardly changed. By mean absolute error in density it is last: $1.5\times10^{-3}$ for MP5, $5.0\times10^{-3}$ for WENO5 and $1.1\times10^{-2}$ for PPMX. The PPMX vortex kept its depth, but it sits 1.2 cells from where it should be, and the density around it rises to 1.016 where the exact value is 1. The offset is consistent with the lag in the wave test, but I did not separate its causes.

On a coarser grid the ranking changes. On 32 by 32 cells MP5 still has the smallest error after 10 trips, $4.1\times10^{-3}$ against $8.4\times10^{-3}$ for PPMX and $1.1\times10^{-2}$ for WENO5. Between 10 and 20 trips its vortex falls from 80 to 54 percent of its depth, and after 20 trips its error is the largest of the three, $1.8\times10^{-2}$ against $1.5\times10^{-2}$ for the other two. I do not know what happens to it between trip 10 and trip 20.

Refining the grid does not show fifth order here. With the vortex on grids from 32 to 256 cells across a box of 16 units, the error falls as the square of the cell size for all three schemes, and on the two finest grids the three errors agree within 3 percent. The solver has two approximations of second order that no reconstruction touches. It treats the average of a cell as the value at its centre when it converts momentum and energy to velocity and pressure, and it uses one flux at the middle of each face. I did not measure which of the two is larger.

### Cost

My first timings had PPMX three times slower than the other two, 587 nanoseconds for a cell in one dimension against 197 and 205. The fault was in my program. It computed the two values at every face from scratch, so it built every PPMX parabola twice. I rewrote the time step in the usual staged form, where each stage finds the velocity and pressure of every cell once, then the two edge values of every cell, then the fluxes. The answers did not change by a single bit, and all three got faster. The runs are on an Apple M4 with 64-bit numbers.

![Time to advance one cell by one time step of three stages, as the fastest of five runs. One dimension: 16,384 cells. Two dimensions: 256 by 256 cells.](figure:tempo/cost)

In one dimension on one core a cell takes 114 nanoseconds per time step with WENO5, 119 with MP5 and 175 with PPMX. In two dimensions the three take 286, 238 and 295 nanoseconds on one core and 77, 74 and 90 on four. PPMX still does the most arithmetic in this solver: two limited edge values for every cell, and then the limiter for the parabola. The cost of MP5 depends on the data, because the solver skips the calculation of the interval when the estimate passes a first cheap comparison. Repeated runs differ by up to 3 percent on one core and 16 percent on four, so the difference between WENO5 and MP5 on four cores is within the scatter.

## Summary

If I had to pick one on these tests alone, I would pick MP5. It had the smallest mean error on the wave, in the shock tube, in the test of Shu and Osher and for the vortex on 48 cells, at a cost close to that of WENO5. It also lost that place on the coarsest vortex grid, and I have not explained why.

WENO5 lost the most height on waves of 16 cells and shorter, because its weights leave their ideal values on smooth data too. PPMX kept the most height on waves of 12 cells and longer and the most depth in the vortex, and it carried both too slowly. It was also the slowest of the three in this solver.

The three schemes repair the same fault. The fit to five cells is accurate on smooth data and overshoots by up to 18 percent of a jump. WENO5 suppresses the overshoot by giving almost no weight to a fit that crosses the jump, MP5 by clipping the estimate to an interval, and PPMX by limiting the parabola in each cell.

The tests cover one way of using the schemes. The solver reconstructs density, velocity and pressure one at a time. A reconstruction in characteristic variables, which are combinations of the three that each belong to one family of waves in the gas, would change the results at shocks. On the smooth vortex at 128 cells and finer the three schemes gave errors within 3 percent of each other, so in those runs another part of the solver sets the error. The timings are for one implementation on one machine.

## The drawings

Your browser computes every drawing on this page from the bar lengths on screen, with [three functions](https://github.com/nairakhils/getakhil/blob/master/src/lib/recon.mjs) that use the same formulas as the solver. A [check](https://github.com/nairakhils/getakhil/blob/master/checks/recon.check.mjs) runs them against the solver's results, and on the wave test the two agree to four digits or better.

## Sources

- Colella and Woodward 1984, [The piecewise parabolic method (PPM) for gas-dynamical simulations](https://doi.org/10.1016/0021-9991(84)90143-8)
- Colella and Sekora 2008, [A limiter for PPM that preserves accuracy at smooth extrema](https://doi.org/10.1016/j.jcp.2008.03.034)
- Einfeldt 1988, [On Godunov-type methods for gas dynamics](https://doi.org/10.1137/0725021)
- Jiang and Shu 1996, [Efficient implementation of weighted ENO schemes](https://doi.org/10.1006/jcph.1996.0130)
- McCorquodale and Colella 2011, [A high-order finite-volume method for conservation laws on locally refined grids](https://doi.org/10.2140/camcos.2011.6.1)
- Shu and Osher 1988, [Efficient implementation of essentially non-oscillatory shock-capturing schemes](https://doi.org/10.1016/0021-9991(88)90177-5)
- Shu and Osher 1989, [Efficient implementation of essentially non-oscillatory shock-capturing schemes, II](https://doi.org/10.1016/0021-9991(89)90222-2)
- Sod 1978, [A survey of several finite difference methods for systems of nonlinear hyperbolic conservation laws](https://doi.org/10.1016/0021-9991(78)90023-2)
- Suresh and Huynh 1997, [Accurate monotonicity-preserving schemes with Runge-Kutta time stepping](https://doi.org/10.1006/jcph.1997.5745)
- Yee, Sandham and Djomehri 1999, [Low-dissipative high-order shock-capturing methods using characteristic-based filters](https://doi.org/10.1006/jcph.1998.6177)
