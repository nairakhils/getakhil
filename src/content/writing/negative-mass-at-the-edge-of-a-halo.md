---
title: Negative mass at the edge of a halo
description: A rotation curve gives the mass inside every measured radius, and a smooth fit through those masses can put negative mass just outside the edge of a halo. MP5 is one repair. I take its rule apart, switch the pieces off one at a time, and go back to a vortex I could not explain.
date: 2026-12-30
category: computational
tags: [numerical methods, simulations]
math: true
draft: false
---

I made up a halo to see a fit go wrong. I put all the mass of a galaxy in a round halo and let gas with no mass and no pressure of its own trace circular orbits in it. The speed $v$ of the gas at radius $r$ then gives the mass inside that radius, $M = v^2 r / G$. I chose six equally spaced radii and gave myself the exact speed at each. Six exact speeds are six exact masses.

They are not the density at any one radius. For that I need the slope of $M$, and I have $M$ at six radii and nowhere between. So I fitted a smooth curve through the six masses and took its slope. Then I gave the halo an edge. Just outside the edge the fitted curve turned downward, so that a larger sphere held less mass than a smaller one. A falling $M$ means negative mass in between.

In my last post, [The tempo between barlines](/writing/the-tempo-between-barlines/), I met the same trouble with a stopwatch and the bars of a piece of music. I showed three repairs and left two things unfinished. I shortened the rule of one repair, MP5. And I could not say why a vortex on a coarse grid, which MP5 carried well for 10 trips across its box, went badly over the next 10. I went back to both. They turned out to be separate questions, and I can answer only the first.

## Six speeds and a slope

Six equally spaced radii cut the halo into five shells of equal thickness. The mass of a shell is the difference of two neighbouring masses, so the shell masses are exact too. I write $\lambda = dM/dr$ for the mass per unit radius. The density is $\lambda / 4\pi r^2$, and since $r$ is known I work with $\lambda$. A shell's mass divided by its thickness is the average of $\lambda$ over the shell.

A fluid solver on a uniform grid is in the same position. It stores the average density of each cell, and the gas that passes between two cells depends on the density at the edge they share, among other things. The shells stand in for the cells.

I gave the halo a flat rotation curve, the same speed $v_0$ at every radius. Then $M = v_0^2 r / G$, and $\lambda$ is the constant $v_0^2 / G$, which I set to 1. The density is not constant. It falls as $1/r^2$. Then I cut the halo off at an edge, beyond which the mass inside stays the same and the speed falls as $r^{-1/2}$. No real halo ends like that. I chose an abrupt edge because in a solver I reconstruct density across jumps just as sharp, at shocks.

I numbered five consecutive shells 1 to 5 from the inside and asked for $\lambda$ at the outer radius of shell 3, between shells 3 and 4. One polynomial of degree at most five passes through the six masses, and its slope there is

$$
\lambda_{3|4} = \frac{2\lambda_1 - 13\lambda_2 + 47\lambda_3 + 27\lambda_4 - 3\lambda_5}{60},
$$

where $\lambda_1$ to $\lambda_5$ are the shell averages. I call this the five-shell estimate. It leans inward, with three shells inside the radius and two outside. A solver also makes the mirror-image estimate from the outside, and I follow only this one.

![From six orbital speeds to a negative mass. Left: exact circular speeds at six equally spaced radii in a halo cut off at radius 8. The speed is flat inside the edge and falls as the inverse square root of the radius outside. Middle: the mass inside each radius and the polynomial through the six values, highlighted where it falls. Right: each shell's mass divided by its thickness, as thick strokes, and the slope of the polynomial. At radius 9 the slope is negative.](figure:halo/curve)

![The cutoff of the halo moved inward through five shells. Scroll to move it. Above: the mass inside six radii and the curve fitted to them, highlighted where it falls. Below: each shell's mass divided by its thickness, as thick strokes, the slope of the fitted curve, and its value at the marked radius.](scroll:halo/edge)

With the edge one shell inside the radius, shells 1 and 2 are full and shells 3 to 5 are empty. The formula then gives $(2 - 13)/60 = -11/60$, about $-0.18$. In my solver that number would be a density at the edge of a cell, and the run stops when a density is negative.

## Two ranges and their overlap

Suresh and Huynh (1997) keep the five-shell estimate and clip it. Their scheme, MP5, builds an interval from the same five shells. An estimate inside the interval comes back unchanged, and one outside is replaced by the nearer end. A rule that does this is called a limiter. Last time I described the interval as the range from shell 3 towards shell 4, widened where the profile bends, and I left the widening out.

The widening starts from the second difference of the shell averages, which I call the bend:

$$
d_i = \lambda_{i-1} - 2\lambda_i + \lambda_{i+1}.
$$

For a smooth profile and shells of thickness $h$ it is close to $h^2$ times the second derivative of $\lambda$. From the bends of two neighbouring shells comes an agreed bend:

$$
d_{i|i+1} = \mathrm{minmod}\,(4d_i - d_{i+1},\ 4d_{i+1} - d_i,\ d_i,\ d_{i+1}).
$$

Minmod is zero unless all its arguments have the same sign, and then it is the one of smallest size. So the agreed bend is nonzero only when both bends are positive or both are negative, and the larger in size is less than four times the smaller.

Three values at the radius follow:

$$
\lambda^{\rm MD} = \tfrac{1}{2}(\lambda_3 + \lambda_4) - \tfrac{1}{2}\,d_{3|4}, \qquad
\lambda^{\rm UL} = \lambda_3 + \alpha\,(\lambda_3 - \lambda_2), \qquad
\lambda^{\rm LC} = \lambda_3 + \tfrac{1}{2}(\lambda_3 - \lambda_2) + \tfrac{4}{3}\,d_{2|3},
$$

with $\alpha = 4$. The first, $\lambda^{\rm MD}$, is the midpoint of shells 3 and 4 shifted by half the agreed bend. At a peak where the agreed bend is negative, $\lambda^{\rm MD}$ lies above the midpoint. Where the agreed bend is zero it is the midpoint. The second, $\lambda^{\rm UL}$, is shell 3 plus $\alpha$ times the step from shell 2 to shell 3. The third, $\lambda^{\rm LC}$, carries the same step half a shell further and adds four thirds of the agreed bend on the inner side.

The near range spans $\lambda_3$, $\lambda_4$ and $\lambda^{\rm MD}$. The far range spans $\lambda_3$, $\lambda^{\rm UL}$ and $\lambda^{\rm LC}$. The allowed interval is their overlap. Both ranges contain $\lambda_3$, so the overlap is never empty.

With both agreed bends at zero the rule is short. The near range runs from shell 3 to shell 4. The far range starts at the value in shell 3 and extends by four times the step from shell 2 to shell 3. Their overlap is the interval of the last post.

The agreed bends are the part I left out, and I call them the stretch. They do two things. Through $\lambda^{\rm MD}$ the near range can reach past both shells at a peak or a dip. Through $\lambda^{\rm LC}$ the far range can reach to the side of shell 3 that $\lambda^{\rm UL}$ does not cover, which matters where the profile has just turned.

![MP5 at a broad shell of extra mass, a narrow one and the edge of the halo. Scroll to move them inward past the radius. The highlighted band is the overlap of the near range and the far range, which the panel on the right shows with the height stretched. The open circle is the five-shell estimate, the filled dot is the result, and the thin curve is the fit to the five shells.](scroll:halo/ranges)

At the edge, shells 3 and 4 are both empty and their agreed bend is zero. The near range is the single value 0, so the overlap is 0, and MP5 returns 0 where the estimate was $-0.18$. That is a property of this edge. The rule has no reference to zero, and it does not keep values positive in general: for the shell averages 3, 1, 0, 1, 8 it returns $-1/15$.

One part of the published rule is not in the drawing. Before it builds the interval, MP5 compares the estimate with shell 3 and with a simpler bound, and if the estimate lies between them it is returned at once. This early test has a tolerance of $10^{-10}$ on a product of two differences, so an estimate can pass while it lies outside the band by up to about $10^{-5}$. I kept the tolerance as published, and it shows up below. The function on this page computes the band first, because the drawing shows it, and then applies the same test.

## Without the stretch

To see what the stretch is worth I set both agreed bends to zero, changed nothing else, and ran two tests of the last post again. My first stripped version also dropped the early test with its tolerance, so it changed two things at once. I put the test back, and the numbers here are from the second version.

The first test carries a sine wave of density at a constant speed, and the exact wave arrives unchanged. I used the browser functions that I checked against the solver last time, with the third-order Runge-Kutta steps of Shu and Osher (1988). I made two measurements.

For the first I put one wavelength across the box, refined the grid from 16 to 256 cells, and shrank the time step faster than the cells. The error is the mean absolute difference between the cell averages and the exact ones after the wave has crossed the box once. With the full MP5 and with no limiter at all the errors agree to three figures at every grid size. They fall as the cell size to the power 5.0, and at 64 cells the error is $1.2\times10^{-7}$. Without the stretch the error at 64 cells is $2.1\times10^{-4}$, and it falls as a power between 1.8 and 2.4 over those grids.

For the second I used 480 cells and let a wave 16 cells long cross them once. Its height, measured as the size of its Fourier component, is 97 percent of the start with MP5 and 79 percent without the stretch. For a wave 12 cells long the two numbers are 86 and 30 percent.

The second test is the vortex of the last post, in the solver. A uniform flow carries it along the diagonal of a periodic box, and the exact vortex returns to the start after every trip. Its centre is a dip in density. I measure the depth as 1 minus the density of the lowest cell, and I report it as a fraction of the depth at the start. On 48 by 48 cells, after 20 trips, the vortex has 91 percent of its depth with MP5 and 67 percent without the stretch. The mean absolute error in density is $1.5\times10^{-3}$ against $1.6\times10^{-2}$.

![The vortex after 20 trips on 48 by 48 cells, as lines of equal density. The faint lines repeat the start. A small square marks a cell where the limiter changed at least one of its eight edge values in the saved state: density, two velocities and pressure, each at the high side of the cell along both axes.](figure:halo/stretch)

In the state saved after 20 trips, the version without the stretch has changed 1,640 of the 18,432 edge values, 194 of them in the core of the vortex. The density has a minimum there, and an interval that ends at the neighbouring cells cuts into a minimum. From one saved state I cannot say how much of the lost depth came from clipping in the core. The full MP5 has changed 98 edge values and none in the core.

With the stretch MP5 gave the same two numbers as the estimate with no limiter: 91 percent of the depth and an error of $1.5\times10^{-3}$. The two density fields are not identical. They differ by $1.6\times10^{-3}$ at most and by $2\times10^{-4}$ on average.

## The 4 and the time step

In both versions I kept $\alpha$ at 4. The 4 has a condition of its own, on the time step, and my runs do not meet it. I looked at it separately.

Take the simplest case. The profile is carried outward at a constant speed, the shell averages rise steadily outward, the stretch is off, the early test has zero tolerance, and one forward Euler step moves the profile by a fraction $c$ of a cell. Shell $i$ gains what crosses its inner edge and loses what crosses its outer one. Its outer edge value is at most $\lambda_i + \alpha(\lambda_i - \lambda_{i-1})$ and its inner one is at least $\lambda_{i-1}$, so its new average is at least

$$
\lambda_i - c\,(1 + \alpha)(\lambda_i - \lambda_{i-1}).
$$

That is no lower than $\lambda_{i-1}$, the old average of the shell inside it, if $c \le 1/(1+\alpha)$. The outer edge value is also at least $\lambda_i$ and the inner one at most $\lambda_i$, so the new average is no higher than the old one. Every new average then lies between the old averages of its own shell and of the shell inside it, and a profile that rose outward still does. The Runge-Kutta step I use is a weighted average of forward Euler steps, so the bound carries over to it. With $\alpha = 4$ it is a fifth of a cell per step. It is a sufficient condition for this simple case, and I claim no more for it.

In one dimension the fastest wave in my solver moves 0.4 of a cell per step. That is common practice. In the [documentation of MPI-AMRVAC](https://n-claes.github.io/amrvac/md_doc_limiter.html) the same limit of 0.2 is stated for its MP5, with the remark that 0.4 works in practice. I had not measured what the extra factor of two costs.

![A square pulse carried once around a ring of 80 cells by MP5. Scroll to change the size of the time step. Left: the back of the pulse after the step with the largest overshoot, with the exact pulse in grey. Right: the largest value above 1 or below 0 after any completed step, as a fraction of the height of the pulse, against the size of the step. Solid: a limit of 4. Dashed: a limit of 2. The thin vertical line marks a fifth of a cell.](scroll:halo/stride)

Up to 0.3 of a cell per step the pulse overshoots by about a thousandth of a percent of its height. That residue is the tolerance of the early test. With the tolerance at zero the overshoot is below a millionth of a percent, with the stretch or without it. At 0.4 of a cell the overshoot is 0.2 percent whatever the tolerance, at 0.5 it is 1 percent, and at a whole cell per step it is 4.6 percent. With 2 in place of 4 the bound is a third of a cell, and the overshoot stays near a thousandth of a percent up to half a cell.

With this measurement I found an overstatement in the last post. I wrote there that in the ring test the pace stays within the range between the two tempos. It leaves the range by 0.2 percent of the change with MP5 and by 0.9 percent with WENO5, and I have changed the sentence.

## The vortex I could not explain

The second unfinished thing was the vortex on 32 by 32 cells. Its core, where the density is below 0.9, is 8 cells across. In the last post MP5 carried it with the smallest error of the three schemes for 10 trips, and after 20 trips with the largest.

My first guess was that the limiter had started to cut into the core. So I saved the run 40 times a trip and marked every cell where the limiter had changed an edge value in the saved state.

![The cells where MP5 changed an edge value in the state saved after 10 trips on 32 by 32 cells, over the whole box. The lines of equal density show the vortex at the centre.](figure:halo/where)

The guess did not hold up. In the 800 saved states the limiter changed 208,791 edge values. Of those, 98 were within 1.5 units of the cell of lowest density, and only 32 of the 98 came before trip 12. In the state after trip 10, 434 of the 494 changes were more than 3 units from the centre, where the gas should be uniform and carries ripples of about 1 percent. A saved state is not every stage of every step. At this sampling, though, the limiter was working on the ripples and hardly at all on the core.

Then I ran the same vortex with no limiter. At trip 12 I measured 78 percent of the depth in both runs, with density errors of $5.1\times10^{-3}$ for MP5 and $5.0\times10^{-3}$ with no limiter. After that both lost depth faster, MP5 first. MP5 was down to 68 percent at trip 16, and the run with no limiter at trip 18. At trip 20 MP5 had 54 percent and an error of $1.8\times10^{-2}$, and the run with no limiter had 64 percent and $1.4\times10^{-2}$.

![The vortex on 32 by 32 cells over 20 trips. Left: its depth as a fraction of the starting depth. Right: the ratio of its long axis to its short axis. Solid with dots: MP5. Dashed: no limiter. Grey: the same two runs in a box twice as wide with cells of the same size.](figure:halo/round)

I also measured the shape. I took the second moments of the squared density deficit within 2.5 units of its centre, and the ratio of the long axis to the short one is the square root of the ratio of their two eigenvalues. It starts at 1.00. It passed 1.02 at trip 13 with MP5 and at trip 15 without, and 1.06 at trips 15 and 18. After 20 trips it was 1.20 with MP5 and 1.08 without.

Then I changed three things, one at a time. I ran the vortex in a box twice as wide with cells of the same size, in case it was running into its own wake through the periodic boundary. At the time of 20 trips of the small box, which is 10 crossings of the wide one, it had 57 percent of its depth with MP5 and 66 without. I cut the time step from 0.4 to 0.1, and the depth after 20 trips went from 54.1 to 54.3 percent. In two dimensions the 0.4 is the sum over the two axes of the fraction of a cell that the fastest wave crosses in a step, so along each axis it was already about 0.2 for this vortex. I set $\alpha$ to 2 and to 8. After 10 trips the depth was 80 percent for all three values, and after 20 trips it was 47, 54 and 55 percent. The ratio of the axes passed 1.02 at trip 13 in every one of these MP5 runs except the wide box, where it passed at trip 14. None of the changes removed the loss.

So on 32 cells the vortex loses its roundness and its depth with or without a limiter, and with MP5 it happens two to three trips sooner. I do not know the mechanism. In the saved states most of the limiter's changes were out in the ripples, and I have not shown how changes out there reach the core.

## Summary

Without the stretch the errors were larger in both tests: $2.1\times10^{-4}$ against $1.2\times10^{-7}$ for the wave on 64 cells, and 67 percent of the depth against 91 for the vortex on 48 cells. With it, MP5 agreed with the estimate with no limiter to three figures in the wave errors, and to the two figures I quote in the density error of the vortex.

For the simple case I derived, the bound on the time step is a fifth of a cell. I run at 0.4, and I am keeping 0.4 for these runs. Cutting the step changed the depth of the coarse vortex from 54.1 to 54.3 percent, and the square pulse overshot by 0.2 percent. That is one pulse, and I have no bound for other flows.

I still cannot explain why the coarse vortex goes out of round. It does so with and without the limiter, and sooner with it.

## How the numbers were made

Your browser computes the moving drawings with the [same functions](https://github.com/nairakhils/getakhil/blob/master/src/lib/recon.mjs) as last time. The wave and pulse numbers come from those functions.

The vortex numbers come from the solver of the last post: density, velocity and pressure reconstructed one at a time, an HLLE flux, and the same Runge-Kutta steps. An edge value in the counts is the estimate at the high side of a cell, made from that cell's side, for one of four quantities along one of two axes. That gives eight for each cell. The results are saved in [one file](https://github.com/nairakhils/getakhil/blob/master/checks/mp5.results.json).

## Sources

- Suresh and Huynh 1997, [Accurate monotonicity-preserving schemes with Runge-Kutta time stepping](https://doi.org/10.1006/jcph.1997.5745)
- Shu and Osher 1988, [Efficient implementation of essentially non-oscillatory shock-capturing schemes](https://doi.org/10.1016/0021-9991(88)90177-5)
- Yee, Sandham and Djomehri 1999, [Low-dissipative high-order shock-capturing methods using characteristic-based filters](https://doi.org/10.1006/jcph.1998.6177)
- MPI-AMRVAC documentation, [Slope limiters](https://n-claes.github.io/amrvac/md_doc_limiter.html)
