---
title: The figure on the front page
description: The home page draws the orbits of one or two test bodies around a binary. This note gives the equations, the starting conditions and the numerical error.
date: 2026-12-28
category: science
tags: [site, three-body problem]
math: true
---

Each time the home page loads, your browser integrates one or two massless bodies in orbit around a binary and draws their paths with a thin pen. Around a single mass a body would retrace one ellipse. Around a binary the ellipse turns, and over 20 to 40 laps the path fans out through 40 to 190 degrees. Every plate has a number, and the number fixes the mass ratio and the starting conditions, so the same number gives the same drawing. I give the equations first, then the reason the ellipse turns, then the starting conditions and the numerical error.

## Equations

Two point masses $M_1 \geq M_2$ move on a circular orbit of separation $a$, with binary orbital frequency $\Omega_{\rm B} = \sqrt{GM/a^3}$ and $M = M_1 + M_2$. I use units where $GM = a = \Omega_{\rm B} = 1$, and I integrate in the frame that rotates with the binary. In that frame the masses stay on the $x$ axis. With $\mu = M_2/M$, the heavier mass sits at $x = -\mu$ and the lighter one at $x = 1 - \mu$. A massless body obeys

$$
\ddot{x} - 2\dot{y} = -\frac{\partial \Phi}{\partial x}, \qquad
\ddot{y} + 2\dot{x} = -\frac{\partial \Phi}{\partial y}, \qquad
\Phi = -\frac{1-\mu}{r_1} - \frac{\mu}{r_2} - \frac{1}{2}\left(x^2 + y^2\right),
$$

where $r_1$ and $r_2$ are the distances to the two masses. Here $\Phi$ is the sum of the gravitational potential of both masses and the centrifugal potential, and the terms in $\dot{x}$ and $\dot{y}$ are the Coriolis force. The Coriolis force does no work, so the Jacobi constant

$$
C_{\rm J} = -2\Phi - \dot{x}^2 - \dot{y}^2
$$

stays fixed along a path. I use it to measure the error of the integration.

The drawing is in the fixed frame. A body at $(x, y)$ in the rotating frame at time $t$ is at $(x\cos t - y\sin t,\; x\sin t + y\cos t)$ in the fixed frame.

## Why the ellipse turns

Averaged over a binary orbit, each mass is spread into a ring. Far from the binary, the two rings pull on a body in their plane like a point mass with a small correction. To leading order in $a/r$ the averaged potential is

$$
\bar{\Phi}(r) = -\frac{GM}{r} - \frac{GM\,\eta\,a^2}{4r^3}, \qquad \eta = \frac{M_1 M_2}{M^2}.
$$

The second term makes an eccentric orbit precess in the direction the body moves. In one lap the ellipse turns by

$$
\Delta\varpi = \frac{3\pi}{2}\,\eta\left(\frac{a}{p}\right)^2,
$$

where $p$ is the semi-latus rectum of the ellipse. For the plates on the home page the formula gives 1.5 to 4.7 degrees.

I measured the turn per lap of the 962 bodies in 600 plates. It is 1.6 to 5.0 degrees, between 0.99 and 1.18 times the formula. The formula is the leading term in $a/r$ of the orbit-averaged force, so I expect some difference at these distances. For a body that starts at $14a$ the two agree to 0.3 percent.

## Starting conditions

Every plate has a mass ratio $M_2/M_1$ between 0.2 and 1. It has one body, or two in 60 percent of plates.

Each body starts $3.0a$ to $3.6a$ from the centre of mass, moving at right angles to the line between them. Its speed is the one that would make this the closest point of an ellipse around a single mass $M$, with an eccentricity of 0.19 to 0.45 and a far point at most $8a$ away. Around the binary the closest approach comes out up to 0.7 percent nearer than the start. The first body moves in the same sense as the binary. The second moves in either sense with equal odds. I follow each body for 20 to 40 laps.

I do not start bodies closer than $3a$ because closer orbits can be chaotic. I started bodies at $2.3a$ with an eccentricity of 0.5, moving in the same sense as the binary, and integrated them at four time steps. After 30 laps their end points differed by 0.6 to 35 separations, and the difference did not shrink with the step. A drawing of such an orbit would depend on the time step. From $3a$ the same test converges: each halving of the step cut the error by about 20 times.

## Numerical error

I integrate with fourth-order Runge-Kutta. The time step is 0.02 times the smallest of $1/\Omega_{\rm B}$, $\sqrt{r_1^3/GM_1}$ and $\sqrt{r_2^3/GM_2}$.

I tested the code in four ways. First, I set $\mu = 10^{-9}$ and followed a circular orbit of radius $1.7a$ for 14 orbits. Its radius stayed constant to one part in $10^7$, which is the precision of the stored path. Second, I measured the change in $C_{\rm J}$ along every path in 600 plates. The largest change is 3 parts in $10^7$. Third, I repeated 150 plates with a quarter of the time step and followed every body for 40 laps. No body ended more than $0.001a$ from where it ended at the full step. Fourth, I wrote a second integrator in the fixed frame, where the two masses move and there is no Coriolis or centrifugal force. After 10 laps the two codes put a body in the same place to 2 parts in $10^7$ of a separation.

## Drawing

The pen is 0.7 pixels wide and partly transparent, so the drawing darkens where the path crosses itself often. The two small circles at the centre are the orbits of the two masses.

The pen takes 22 seconds to draw a plate and moves at a steady pace along the path. The bodies themselves are faster near the binary than far from it.

The code is about 400 lines of TypeScript with no libraries. [`threebody.ts`](https://github.com/nairakhils/getakhil/blob/master/src/lib/threebody.ts) holds the physics, [`figure.ts`](https://github.com/nairakhils/getakhil/blob/master/src/scripts/figure.ts) draws, and [`physics.ts`](https://github.com/nairakhils/getakhil/blob/master/checks/physics.ts) runs the tests above. Once the pen stops, the page does no more drawing.
