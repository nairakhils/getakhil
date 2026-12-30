// tiles.c: does the order in which a grid code visits its cells change its speed?
//
// The program solves the two-dimensional Euler equations of gas dynamics on a
// periodic square grid with a first-order finite-volume scheme (Rusanov fluxes,
// forward Euler in time). One time step is four sweeps:
//
//   1. conserved variables -> velocity, pressure, sound speed
//   2. fluxes through the faces that point along x
//   3. fluxes through the faces that point along y
//   4. new state = old state - (dt / dx) * (difference of the fluxes)
//
// Sweeps 1 to 3 write scratch arrays that sweep 4 reads. The grid is cut into
// rectangular tiles, and the four sweeps run on one tile before the next tile
// starts. A tile as large as the grid is the usual order: each sweep crosses
// the whole grid. The four loops are the same compiled code in both orders, so
// every tile size must give the same answer to the last bit, and the program
// checks that it does.
//
// It prints the time for one cell to advance one step, in nanoseconds, for a
// range of grid sizes and tile sizes, on one thread and on several.
//
// Build and run:  sh checks/tiles.sh            (or: npm run bench:tiles)
// By hand:        cc -std=c11 -O3 -ffp-contract=off -o tiles checks/tiles.c -lm -lpthread
// Options:        --n 2048       side of the grid for the tile sweep
//                 --threads 4    thread count for the threaded tile sweep
//                 --rows 16      height of the tiles in the grid-size sweep,
//                                which are whole rows of the grid
//                 --quick        a short run, to test the program
//                 --tiles-only   skip the grid-size sweep
//                 --json FILE    also write the results as JSON
//
// The layout of the arrays in memory changes the speed and not the answer.
// Fields that start a whole number of 16 KB apart (4 KB on many processors)
// compete for the same few lines of the first-level cache, which checks/ways.c
// measures. So each field starts 1 KB further into a 4 KB block than the field
// before it.
//                 --packed       no stagger: each field starts where the last ends
//                 --pad P        P unused doubles at the end of every row
//                 --strides      instead of the sweeps above, hold the grid at
//                                --n cells and lengthen its rows through the
//                                nearest power of two (most telling with --packed)
//                 --square Q     side of the square tiles in that sweep

#if defined(__linux__)
#define _GNU_SOURCE
#endif

#include <math.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#if defined(__APPLE__)
#include <pthread/qos.h>
#include <sys/sysctl.h>
#endif

#ifndef BUILD_FLAGS
#define BUILD_FLAGS "unknown"
#endif

#define GAMMA 1.4 // ratio of specific heats
#define NF 4      // conserved fields: density, x momentum, y momentum, energy
#define CFL 0.8
#define MAX_THREADS 64

enum { VX, VY, PR, CS, NP }; // scratch fields of sweep 1

// The layout of the arrays that span the width of the grid. A row holds
// `row_pad` doubles more than it needs. With `stagger` set, a field starts
// STAGGER doubles further into a block of STAGGER_BLOCK doubles than the field
// before it. Neither changes the arithmetic.
#define STAGGER 128       // 1 KB
#define STAGGER_BLOCK 512 // 4 KB
static int row_pad = 0, stagger = 1;

// Doubles from the start of one field to the start of the next, for fields of
// `count` doubles.
static size_t plane_size(size_t count, int staggered) {
    if (!staggered) return count;
    return (count + STAGGER_BLOCK - 1) / STAGGER_BLOCK * STAGGER_BLOCK + STAGGER;
}

static void die(const char *what) {
    fprintf(stderr, "error: %s\n", what);
    exit(2);
}

static double *alloc_doubles(size_t count) {
    void *p = NULL;
    const size_t bytes = (count ? count : 1) * sizeof(double);
    if (posix_memalign(&p, 128, bytes)) die("out of memory");
    memset(p, 0, bytes);
    return p;
}

static double now(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + 1e-9 * (double)ts.tv_nsec;
}

// ---------------------------------------------------------------- the grid

// n * n cells with one ring of ghost cells. Each field is one plane of
// n + 2 rows, x along a row.
typedef struct {
    int n;        // cells on a side
    int s;        // doubles in a row, n + 2 + row_pad
    size_t plane; // doubles from one field to the next
    double *u;    // the state now
    double *v;    // the state after the step
} Grid;

// Field f of `base`, pointing at cell (0, 0): cell (i, j) is at [i + j * s],
// for i and j from -1 to n.
static inline double *field(double *base, const Grid *g, int f) {
    return base + (size_t)f * g->plane + (size_t)g->s + 1;
}

static Grid grid_new(int n) {
    Grid g;
    g.n = n;
    g.s = n + 2 + row_pad;
    g.plane = plane_size((size_t)g.s * (size_t)(n + 2), stagger);
    g.u = alloc_doubles(NF * g.plane);
    g.v = alloc_doubles(NF * g.plane);
    return g;
}

static void grid_free(Grid *g) {
    free(g->u);
    free(g->v);
}

// Copy the opposite edge into each ghost cell (periodic boundaries).
static void ghost_fill(const Grid *g) {
    const ptrdiff_t n = g->n, s = g->s;
    for (int f = 0; f < NF; f++) {
        double *u = field(g->u, g, f);
        for (ptrdiff_t j = 0; j < n; j++) {
            u[-1 + j * s] = u[n - 1 + j * s];
            u[n + j * s] = u[j * s];
        }
        for (ptrdiff_t i = -1; i <= n; i++) {
            u[i - s] = u[i + (n - 1) * s];
            u[i + n * s] = u[i];
        }
    }
}

// A density wave carried by a uniform flow at uniform pressure. Its exact
// solution is the same wave, moved by velocity * time.
static const double WAVE_VX = 1.0, WAVE_VY = 0.5, WAVE_P = 1.0, WAVE_AMP = 0.2;

static double wave_density(double x, double y, double t) {
    const double two_pi = 6.283185307179586;
    return 1.0 + WAVE_AMP * sin(two_pi * ((x - WAVE_VX * t) + (y - WAVE_VY * t)));
}

static void init_wave(const Grid *g) {
    const int n = g->n, s = g->s;
    double *r = field(g->u, g, 0), *mx = field(g->u, g, 1);
    double *my = field(g->u, g, 2), *e = field(g->u, g, 3);
    for (int j = 0; j < n; j++) {
        for (int i = 0; i < n; i++) {
            const double rho = wave_density((i + 0.5) / n, (j + 0.5) / n, 0.0);
            const ptrdiff_t at = i + (ptrdiff_t)j * s;
            r[at] = rho;
            mx[at] = rho * WAVE_VX;
            my[at] = rho * WAVE_VY;
            e[at] = WAVE_P / (GAMMA - 1.0) + 0.5 * rho * (WAVE_VX * WAVE_VX + WAVE_VY * WAVE_VY);
        }
    }
}

// dt / dx for a stable step: CFL / (fastest x signal + fastest y signal).
static double step_ratio(const Grid *g) {
    const int n = g->n, s = g->s;
    const double *r = field(g->u, g, 0), *mx = field(g->u, g, 1);
    const double *my = field(g->u, g, 2), *e = field(g->u, g, 3);
    double sx = 0, sy = 0;
    for (int j = 0; j < n; j++) {
        for (int i = 0; i < n; i++) {
            const ptrdiff_t at = i + (ptrdiff_t)j * s;
            const double vx = mx[at] / r[at], vy = my[at] / r[at];
            const double p = (GAMMA - 1.0) * (e[at] - 0.5 * r[at] * (vx * vx + vy * vy));
            const double c = sqrt(GAMMA * p / r[at]);
            if (fabs(vx) + c > sx) sx = fabs(vx) + c;
            if (fabs(vy) + c > sy) sy = fabs(vy) + c;
        }
    }
    return CFL / (sx + sy);
}

// ------------------------------------------------------------- the sweeps

// Sweep 1, one row: velocity, pressure and sound speed of w cells.
static void prim_row(int w, const double *restrict r, const double *restrict mx,
                     const double *restrict my, const double *restrict e,
                     double *restrict vx, double *restrict vy, double *restrict p,
                     double *restrict c) {
    for (int a = 0; a < w; a++) {
        const double inv = 1.0 / r[a];
        const double x = mx[a] * inv, y = my[a] * inv;
        const double pr = (GAMMA - 1.0) * (e[a] - 0.5 * r[a] * (x * x + y * y));
        vx[a] = x;
        vy[a] = y;
        p[a] = pr;
        c[a] = sqrt(GAMMA * pr * inv);
    }
}

// Sweeps 2 and 3, one row: the Rusanov flux through n faces. L and R are the
// cells on the two sides of each face. `mn` and `vn` are the momentum and
// velocity along the face normal, and `mt` is the momentum across it.
static void flux_row(int n,
                     const double *rL, const double *mnL, const double *mtL, const double *eL,
                     const double *vnL, const double *pL, const double *cL,
                     const double *rR, const double *mnR, const double *mtR, const double *eR,
                     const double *vnR, const double *pR, const double *cR,
                     double *restrict f_r, double *restrict f_mn, double *restrict f_mt,
                     double *restrict f_e) {
    for (int a = 0; a < n; a++) {
        const double sl = fabs(vnL[a]) + cL[a], sr = fabs(vnR[a]) + cR[a];
        const double h = 0.5 * (sl > sr ? sl : sr);
        f_r[a] = 0.5 * (mnL[a] + mnR[a]) - h * (rR[a] - rL[a]);
        f_mn[a] = 0.5 * (mnL[a] * vnL[a] + pL[a] + mnR[a] * vnR[a] + pR[a]) - h * (mnR[a] - mnL[a]);
        f_mt[a] = 0.5 * (mtL[a] * vnL[a] + mtR[a] * vnR[a]) - h * (mtR[a] - mtL[a]);
        f_e[a] = 0.5 * ((eL[a] + pL[a]) * vnL[a] + (eR[a] + pR[a]) * vnR[a]) - h * (eR[a] - eL[a]);
    }
}

// Sweep 4, one row of one field. `fx` holds n + 1 x-face fluxes, `lo` and
// `hi` the y-face fluxes below and above the row.
static void update_row(int n, double k, const double *restrict u, const double *restrict fx,
                       const double *restrict lo, const double *restrict hi, double *restrict v) {
    for (int a = 0; a < n; a++) {
        v[a] = u[a] - k * ((fx[a + 1] - fx[a]) + (hi[a] - lo[a]));
    }
}

// ---------------------------------------------------------------- one tile

typedef struct {
    int i0, j0; // first cell
    int tx, ty; // cells along x and y
} Tile;

// The scratch arrays of one thread, large enough for its largest tile. Their
// rows are `pad` doubles longer than the tile needs.
typedef struct {
    double *prim, *fx, *fy;
    size_t prim_plane, fx_plane, fy_plane;
    int pad;
} Scratch;

static Scratch scratch_new(int tx, int ty, int pad, int staggered) {
    Scratch sc;
    sc.pad = pad;
    sc.prim_plane = plane_size((size_t)(tx + 2 + pad) * (size_t)(ty + 2), staggered);
    sc.fx_plane = plane_size((size_t)(tx + 1 + pad) * (size_t)ty, staggered);
    sc.fy_plane = plane_size((size_t)(tx + pad) * (size_t)(ty + 1), staggered);
    sc.prim = alloc_doubles(NP * sc.prim_plane);
    sc.fx = alloc_doubles(NF * sc.fx_plane);
    sc.fy = alloc_doubles(NF * sc.fy_plane);
    return sc;
}

static void scratch_free(Scratch *sc) {
    free(sc->prim);
    free(sc->fx);
    free(sc->fy);
}

// Bytes of scratch that a tile of tx by ty cells writes and reads.
static double scratch_bytes(int tx, int ty) {
    return 8.0 * (NP * (double)(tx + 2) * (ty + 2) + NF * (double)(tx + 1) * ty +
                  NF * (double)tx * (ty + 1));
}

// Advance one tile by one step: read g->u, write g->v. k is dt / dx.
static void step_tile(const Grid *g, Tile t, const Scratch *sc, double k) {
    const ptrdiff_t s = g->s, h = t.ty + 2;
    // Row lengths of the three scratch arrays.
    const ptrdiff_t w = t.tx + 2 + sc->pad, wx = t.tx + 1 + sc->pad, wy = t.tx + sc->pad;
    const double *u[NF];
    double *v[NF], *pr[NP], *fx[NF], *fy[NF];
    for (int f = 0; f < NF; f++) {
        u[f] = field(g->u, g, f);
        v[f] = field(g->v, g, f);
        fx[f] = sc->fx + (size_t)f * sc->fx_plane;
        fy[f] = sc->fy + (size_t)f * sc->fy_plane;
    }
    for (int f = 0; f < NP; f++) pr[f] = sc->prim + (size_t)f * sc->prim_plane;

    // Sweep 1: the tile and the ring of cells around it.
    for (ptrdiff_t b = 0; b < h; b++) {
        const ptrdiff_t at = (t.j0 - 1 + b) * s + (t.i0 - 1), q = b * w;
        prim_row(t.tx + 2, u[0] + at, u[1] + at, u[2] + at, u[3] + at,
                 pr[VX] + q, pr[VY] + q, pr[PR] + q, pr[CS] + q);
    }

    // Sweep 2: tx + 1 faces in each of ty rows. Face a lies between cells
    // a - 1 and a of the row. The normal is x.
    for (ptrdiff_t b = 0; b < t.ty; b++) {
        const ptrdiff_t at = (t.j0 + b) * s + (t.i0 - 1), q = (b + 1) * w, o = b * wx;
        flux_row(t.tx + 1,
                 u[0] + at, u[1] + at, u[2] + at, u[3] + at, pr[VX] + q, pr[PR] + q, pr[CS] + q,
                 u[0] + at + 1, u[1] + at + 1, u[2] + at + 1, u[3] + at + 1,
                 pr[VX] + q + 1, pr[PR] + q + 1, pr[CS] + q + 1,
                 fx[0] + o, fx[1] + o, fx[2] + o, fx[3] + o);
    }

    // Sweep 3: tx faces in each of ty + 1 rows. Row b lies between cell rows
    // b - 1 and b. The normal is y, so the two momenta trade places.
    for (ptrdiff_t b = 0; b <= t.ty; b++) {
        const ptrdiff_t lo = (t.j0 - 1 + b) * s + t.i0, hi = lo + s;
        const ptrdiff_t ql = b * w + 1, qh = ql + w, o = b * wy;
        flux_row(t.tx,
                 u[0] + lo, u[2] + lo, u[1] + lo, u[3] + lo, pr[VY] + ql, pr[PR] + ql, pr[CS] + ql,
                 u[0] + hi, u[2] + hi, u[1] + hi, u[3] + hi, pr[VY] + qh, pr[PR] + qh, pr[CS] + qh,
                 fy[0] + o, fy[2] + o, fy[1] + o, fy[3] + o);
    }

    // Sweep 4: the new state of the tile's own cells.
    for (ptrdiff_t b = 0; b < t.ty; b++) {
        const ptrdiff_t at = (t.j0 + b) * s + t.i0;
        for (int f = 0; f < NF; f++) {
            update_row(t.tx, k, u[f] + at, fx[f] + b * wx, fy[f] + b * wy,
                       fy[f] + (b + 1) * wy, v[f] + at);
        }
    }
}

// The tiles of an n * n grid, row by row. Tiles on the far edges are cut short.
static Tile *make_tiles(int n, int tx, int ty, int *count) {
    const int nx = (n + tx - 1) / tx, ny = (n + ty - 1) / ty;
    Tile *tiles = malloc(sizeof(Tile) * (size_t)nx * (size_t)ny);
    if (!tiles) die("out of memory");
    int k = 0;
    for (int j0 = 0; j0 < n; j0 += ty) {
        for (int i0 = 0; i0 < n; i0 += tx) {
            Tile t = {i0, j0, i0 + tx > n ? n - i0 : tx, j0 + ty > n ? n - j0 : ty};
            tiles[k++] = t;
        }
    }
    *count = k;
    return tiles;
}

// ------------------------------------------------------------- the threads

// Thread `id` of `threads` takes one unbroken run of the tile list. The
// workers spin between steps, so a step starts without a system call.
typedef struct {
    Grid *g;
    Tile *tiles;
    int ntiles, threads;
    double k;
    Scratch scratch[MAX_THREADS];
    pthread_t handle[MAX_THREADS];
    atomic_int step, done, quit;
} Pool;

typedef struct {
    Pool *pool;
    int id;
} Worker;

static inline void relax(void) {
#if defined(__aarch64__)
    __asm__ volatile("yield");
#elif defined(__x86_64__)
    __builtin_ia32_pause();
#endif
}

static void prefer_fast_cores(void) {
#if defined(__APPLE__)
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
#endif
}

static void run_share(Pool *p, int id) {
    const int lo = (int)((int64_t)p->ntiles * id / p->threads);
    const int hi = (int)((int64_t)p->ntiles * (id + 1) / p->threads);
    for (int t = lo; t < hi; t++) step_tile(p->g, p->tiles[t], &p->scratch[id], p->k);
}

static void *worker_main(void *arg) {
    Worker *w = arg;
    Pool *p = w->pool;
    prefer_fast_cores();
    int seen = 0;
    for (;;) {
        while (atomic_load(&p->step) == seen) {
            if (atomic_load(&p->quit)) return NULL;
            relax();
        }
        seen = atomic_load(&p->step);
        run_share(p, w->id);
        atomic_fetch_add(&p->done, 1);
    }
}

static Worker workers[MAX_THREADS];

static void pool_start(Pool *p, Grid *g, int tx, int ty, int threads, double k) {
    p->g = g;
    p->tiles = make_tiles(g->n, tx, ty, &p->ntiles);
    p->threads = threads;
    p->k = k;
    atomic_store(&p->step, 0);
    atomic_store(&p->done, 0);
    atomic_store(&p->quit, 0);
    // Scratch as wide as the grid is laid out like the grid. The scratch of
    // a narrower tile stays packed.
    const int wide = tx >= g->n;
    for (int id = 0; id < threads; id++) {
        p->scratch[id] = scratch_new(tx, ty, wide ? row_pad : 0, wide && stagger);
    }
    for (int id = 1; id < threads; id++) {
        workers[id].pool = p;
        workers[id].id = id;
        if (pthread_create(&p->handle[id], NULL, worker_main, &workers[id])) die("no thread");
    }
}

static void pool_stop(Pool *p) {
    atomic_store(&p->quit, 1);
    for (int id = 1; id < p->threads; id++) pthread_join(p->handle[id], NULL);
    for (int id = 0; id < p->threads; id++) scratch_free(&p->scratch[id]);
    free(p->tiles);
}

static void advance(Pool *p, int steps) {
    Grid *g = p->g;
    for (int n = 0; n < steps; n++) {
        ghost_fill(g);
        atomic_store(&p->done, 0);
        atomic_fetch_add(&p->step, 1);
        run_share(p, 0);
        while (atomic_load(&p->done) < p->threads - 1) relax();
        double *swap = g->u;
        g->u = g->v;
        g->v = swap;
    }
}

// ----------------------------------------------------------- measurements

// The sum of a field over the cells, with the rounding error carried along.
static double field_sum(const Grid *g, int f) {
    const int n = g->n, s = g->s;
    const double *u = field(g->u, g, f);
    double sum = 0, carry = 0;
    for (int j = 0; j < n; j++) {
        for (int i = 0; i < n; i++) {
            const double x = u[i + (ptrdiff_t)j * s], t = sum + x;
            carry += fabs(sum) >= fabs(x) ? (sum - t) + x : (x - t) + sum;
            sum = t;
        }
    }
    return sum + carry;
}

// A hash of every bit of the state (FNV-1a).
static uint64_t state_hash(const Grid *g) {
    uint64_t h = 1469598103934665603ull;
    for (int f = 0; f < NF; f++) {
        const double *u = field(g->u, g, f);
        for (int j = 0; j < g->n; j++) {
            const unsigned char *row = (const unsigned char *)(u + (ptrdiff_t)j * g->s);
            for (size_t b = 0; b < sizeof(double) * (size_t)g->n; b++) {
                h = (h ^ row[b]) * 1099511628211ull;
            }
        }
    }
    return h;
}

typedef struct {
    double ns_min, ns_med; // nanoseconds for one cell to advance one step
    double drift;          // largest relative change of a conserved total
    uint64_t hash;         // of the final state
} Result;

static int by_value(const void *a, const void *b) {
    const double x = *(const double *)a, y = *(const double *)b;
    return (x > y) - (x < y);
}

#define WARM_STEPS 2
#define MAX_REPS 32

// Run 2 + reps * steps steps on an n * n grid cut into tx * ty tiles, and
// time each of the `reps` batches.
static Result measure(int n, int tx, int ty, int threads, int steps, int reps) {
    static Pool pool;
    Grid g = grid_new(n);
    init_wave(&g);
    const double k = step_ratio(&g);
    double before[NF], ns[MAX_REPS];
    for (int f = 0; f < NF; f++) before[f] = field_sum(&g, f);

    pool_start(&pool, &g, tx, ty, threads, k);
    advance(&pool, WARM_STEPS);
    for (int r = 0; r < reps; r++) {
        const double t0 = now();
        advance(&pool, steps);
        ns[r] = 1e9 * (now() - t0) / ((double)n * n * steps);
    }
    pool_stop(&pool);

    Result out;
    qsort(ns, (size_t)reps, sizeof(double), by_value);
    out.ns_min = ns[0];
    out.ns_med = ns[reps / 2];
    out.drift = 0;
    for (int f = 0; f < NF; f++) {
        const double d = fabs(field_sum(&g, f) - before[f]) / fabs(before[f]);
        if (d > out.drift) out.drift = d;
    }
    out.hash = state_hash(&g);
    grid_free(&g);
    return out;
}

// Carry the wave to `time` on an n * n grid and compare with the exact
// solution. Returns the mean absolute error of the density, and the largest
// departure of the velocity and pressure from their uniform values.
static double wave_error(int n, int tile, double time, double *uniform) {
    static Pool pool;
    Grid g = grid_new(n);
    init_wave(&g);
    const double k0 = step_ratio(&g);
    const int steps = (int)ceil(time * n / k0);
    pool_start(&pool, &g, tile, tile, 1, time * n / steps);
    advance(&pool, steps);
    pool_stop(&pool);

    const double *r = field(g.u, &g, 0), *mx = field(g.u, &g, 1);
    const double *my = field(g.u, &g, 2), *e = field(g.u, &g, 3);
    double err = 0, worst = 0;
    for (int j = 0; j < n; j++) {
        for (int i = 0; i < n; i++) {
            const ptrdiff_t at = i + (ptrdiff_t)j * g.s;
            const double vx = mx[at] / r[at], vy = my[at] / r[at];
            const double p = (GAMMA - 1.0) * (e[at] - 0.5 * r[at] * (vx * vx + vy * vy));
            err += fabs(r[at] - wave_density((i + 0.5) / n, (j + 0.5) / n, time));
            if (fabs(vx - WAVE_VX) > worst) worst = fabs(vx - WAVE_VX);
            if (fabs(vy - WAVE_VY) > worst) worst = fabs(vy - WAVE_VY);
            if (fabs(p - WAVE_P) > worst) worst = fabs(p - WAVE_P);
        }
    }
    grid_free(&g);
    *uniform = worst;
    return err / ((double)n * n);
}

// ------------------------------------------------------------ the machine

typedef struct {
    char cpu[128];
    long long l1d, l2, l3, ram, line;
    int fast_cores;
} Machine;

static Machine machine(void) {
    Machine m;
    memset(&m, 0, sizeof m);
    strcpy(m.cpu, "unknown");
#if defined(__APPLE__)
    size_t len = sizeof m.cpu;
    sysctlbyname("machdep.cpu.brand_string", m.cpu, &len, NULL, 0);
    const char *names[] = {"hw.perflevel0.l1dcachesize", "hw.perflevel0.l2cachesize",
                           "hw.perflevel0.l3cachesize", "hw.memsize", "hw.cachelinesize"};
    long long *slots[] = {&m.l1d, &m.l2, &m.l3, &m.ram, &m.line};
    for (int i = 0; i < 5; i++) {
        int64_t value = 0;
        len = sizeof value;
        if (sysctlbyname(names[i], &value, &len, NULL, 0) == 0) *slots[i] = value;
    }
    int cores = 0;
    len = sizeof cores;
    if (sysctlbyname("hw.perflevel0.physicalcpu", &cores, &len, NULL, 0) == 0) m.fast_cores = cores;
#elif defined(__linux__)
    FILE *info = fopen("/proc/cpuinfo", "r");
    char text[256];
    while (info && fgets(text, sizeof text, info)) {
        if (strncmp(text, "model name", 10) == 0) {
            const char *colon = strchr(text, ':');
            if (colon) {
                snprintf(m.cpu, sizeof m.cpu, "%s", colon + 2);
                m.cpu[strcspn(m.cpu, "\n")] = 0;
            }
            break;
        }
    }
    if (info) fclose(info);
    m.l1d = sysconf(_SC_LEVEL1_DCACHE_SIZE);
    m.l2 = sysconf(_SC_LEVEL2_CACHE_SIZE);
    m.l3 = sysconf(_SC_LEVEL3_CACHE_SIZE);
    m.line = sysconf(_SC_LEVEL1_DCACHE_LINESIZE);
    m.ram = (long long)sysconf(_SC_PHYS_PAGES) * sysconf(_SC_PAGE_SIZE);
#endif
    if (m.fast_cores < 1) {
        const long online = sysconf(_SC_NPROCESSORS_ONLN);
        m.fast_cores = online >= 4 ? 4 : (online > 0 ? (int)online : 1);
    }
    return m;
}

static const char *size_text(double bytes, char *buf, size_t len) {
    if (bytes >= 1073741824.0) snprintf(buf, len, "%.1f GB", bytes / 1073741824.0);
    else if (bytes >= 1048576.0) snprintf(buf, len, "%.1f MB", bytes / 1048576.0);
    else snprintf(buf, len, "%.0f KB", bytes / 1024.0);
    return buf;
}

// ------------------------------------------------------------------- main

typedef struct {
    const char *kind; // "none", "square" or "strip"
    int threads, tx, ty;
    Result r;
    int same_bits;
} Row;

// One row length of the row-length sweep: the same cells, with no tiles, in
// strips and in squares.
typedef struct {
    int s; // doubles in a row of the grid
    Result none, strip, square;
    int same_bits;
} Stride;

static int by_int(const void *a, const void *b) {
    return *(const int *)a - *(const int *)b;
}

static int steps_for(int n, double updates) {
    const double steps = updates / ((double)n * n);
    return steps < 2 ? 2 : (int)(steps + 0.5);
}

int main(int argc, char **argv) {
    int n_main = 2048, threads = 0, rows_tall = 16, quick = 0, tiles_only = 0;
    int strides = 0, square = 16;
    const char *json_path = NULL;
    for (int a = 1; a < argc; a++) {
        if (!strcmp(argv[a], "--quick")) quick = 1;
        else if (!strcmp(argv[a], "--tiles-only")) tiles_only = 1;
        else if (!strcmp(argv[a], "--n") && a + 1 < argc) n_main = atoi(argv[++a]);
        else if (!strcmp(argv[a], "--threads") && a + 1 < argc) threads = atoi(argv[++a]);
        else if (!strcmp(argv[a], "--rows") && a + 1 < argc) rows_tall = atoi(argv[++a]);
        else if (!strcmp(argv[a], "--json") && a + 1 < argc) json_path = argv[++a];
        else if (!strcmp(argv[a], "--pad") && a + 1 < argc) row_pad = atoi(argv[++a]);
        else if (!strcmp(argv[a], "--packed")) stagger = 0;
        else if (!strcmp(argv[a], "--strides")) strides = 1;
        else if (!strcmp(argv[a], "--square") && a + 1 < argc) square = atoi(argv[++a]);
        else die("usage: tiles [--n N] [--threads T] [--rows R] [--quick] [--tiles-only] [--json FILE]\n"
                 "             [--packed] [--pad P] [--strides] [--square Q]");
    }
    const Machine m = machine();
    if (threads < 1) threads = m.fast_cores;
    if (threads > MAX_THREADS) threads = MAX_THREADS;
    if (quick && n_main > 512) n_main = 512;
    if (n_main < 16 || rows_tall < 1) die("--n must be at least 16 and --rows at least 1");
    if (row_pad < 0 || square < 1) die("--pad cannot be negative and --square must be at least 1");
    const double updates = quick ? 4e6 : 8e7; // cell updates in one timed batch
    const int reps = quick ? 3 : 5;
    const int n_top = quick ? 1024 : 4096;
    int failed = 0;
    char a[32], b[32], c[32];

    prefer_fast_cores();
    printf("machine   %s, %d fast cores\n", m.cpu, m.fast_cores);
    printf("caches    L1d %s, L2 %s, L3 %s, line %lld B, memory %s\n",
           size_text((double)m.l1d, a, sizeof a), size_text((double)m.l2, b, sizeof b),
           m.l3 > 0 ? size_text((double)m.l3, c, sizeof c) : "none", m.line,
           size_text((double)m.ram, (char[32]){0}, 32));
    printf("build     %s, flags %s\n", __VERSION__, BUILD_FLAGS);
    printf("layout    fields %s, %d unused doubles after each row\n\n",
           stagger ? "staggered by 1 KB" : "packed", row_pad);

    // 1. The scheme is first order: halving the cell should halve the error.
    printf("density wave carried to t = 0.25 (velocity and pressure should stay uniform)\n");
    printf("%8s %14s %8s %12s\n", "cells", "mean error", "order", "nonuniform");
    const int vn[3] = {64, 128, 256};
    double verr[3], vuni[3], vorder[3] = {0, 0, 0};
    for (int i = 0; i < 3; i++) {
        verr[i] = wave_error(vn[i], vn[i], 0.25, &vuni[i]);
        if (i) vorder[i] = log2(verr[i - 1] / verr[i]);
        printf("%5d^2 %14.4e %8.3f %12.1e\n", vn[i], verr[i], vorder[i], vuni[i]);
        if (vuni[i] > 1e-11) failed = 1;
    }
    if (!(vorder[2] > 0.7 && vorder[2] < 1.2)) failed = 1;

    // 2. Cost of a cell as the grid grows, with and without tiles, one thread.
    if (!tiles_only && !strides) {
        printf("\none thread: nanoseconds for one cell to advance one step\n");
        printf("%8s %10s %10s %14s %7s %10s\n", "cells", "memory", "no tiles", "tiles (rows)",
               "ratio", "same bits");
    }
    int gn[16], gcount = 0, gtile[16], gsame[16];
    Result g_none[16], g_tile[16];
    for (int n = 64; n <= n_top && !tiles_only && !strides; n *= 2) {
        const int i = gcount++, steps = steps_for(n, updates);
        gn[i] = n;
        gtile[i] = rows_tall < n ? rows_tall : n;
        g_none[i] = measure(n, n, n, 1, steps, reps);
        g_tile[i] = gtile[i] < n ? measure(n, n, gtile[i], 1, steps, reps) : g_none[i];
        gsame[i] = g_tile[i].hash == g_none[i].hash;
        if (!gsame[i] || g_none[i].drift > 1e-10 || g_tile[i].drift > 1e-10) failed = 1;
        const double bytes = 8.0 * 2 * NF * (n + 2.0) * (n + 2.0) + scratch_bytes(n, n);
        printf("%5d^2 %10s %10.2f %8.2f (%3d) %7.2f %10s\n", n, size_text(bytes, a, sizeof a),
               g_none[i].ns_min, g_tile[i].ns_min, gtile[i], g_none[i].ns_min / g_tile[i].ns_min,
               gsame[i] ? "yes" : "NO");
        fflush(stdout);
    }

    // 3. Cost of a cell against the shape of the tile, on one thread and on several.
    static Row rows[256];
    int count = 0;
    const int thread_counts[2] = {1, threads};
    for (int pass = 0; pass < (threads > 1 ? 2 : 1) && !strides; pass++) {
        const int T = thread_counts[pass], n = n_main, steps = steps_for(n, updates);
        const int first = count;
        // No tiles: each thread sweeps one slab of whole rows.
        rows[count++] = (Row){"none", T, n, (n + T - 1) / T, {0}, 1};
        for (int t = 8; t <= n / 2; t *= 2) rows[count++] = (Row){"square", T, t, t, {0}, 1};
        for (int t = 1; t <= 256 && t <= n / (2 * T); t *= 2) rows[count++] = (Row){"strip", T, n, t, {0}, 1};

        printf("\n%d^2 cells, %d thread%s: nanoseconds for one cell to advance one step\n", n, T,
               T > 1 ? "s" : "");
        printf("%-8s %13s %12s %9s %9s %8s %10s\n", "tiles", "cells", "scratch", "fastest", "median",
               "speedup", "same bits");
        static uint64_t reference;
        for (int i = first; i < count; i++) {
            Row *row = &rows[i];
            row->r = measure(n, row->tx, row->ty, T, steps, reps);
            if (pass == 0 && i == first) reference = row->r.hash;
            row->same_bits = row->r.hash == reference;
            if (!row->same_bits || row->r.drift > 1e-10) failed = 1;
            snprintf(a, sizeof a, "%d x %d", row->tx, row->ty);
            printf("%-8s %13s %12s %9.2f %9.2f %8.2f %10s\n", row->kind, a,
                   size_text(scratch_bytes(row->tx, row->ty), b, sizeof b), row->r.ns_min,
                   row->r.ns_med, rows[first].r.ns_min / row->r.ns_min, row->same_bits ? "yes" : "NO");
            fflush(stdout);
        }
    }

    // 4. The same cells in rows of different lengths, on one thread. The
    // lengths run through the power of two nearest the shortest row.
    static Stride lens[64];
    int nlens = 0;
    if (strides) {
        const int n = n_main, steps = steps_for(n, updates), base = n + 2, pad_given = row_pad;
        int power = 1;
        while (2 * power - base < base - power) power *= 2; // the power of two nearest the row
        const int offsets[] = {-64, -32, -16, -8, -4, -2, -1, 0, 1, 2, 4, 8, 16, 32, 64, 128};
        int list[32], listed = 0;
        list[listed++] = base;
        for (size_t i = 0; i < sizeof offsets / sizeof offsets[0]; i++) {
            if (power + offsets[i] > base) list[listed++] = power + offsets[i];
        }
        qsort(list, (size_t)listed, sizeof(int), by_int);
        const int strip = rows_tall < n ? rows_tall : n, side = square < n ? square : n;

        printf("\n%d^2 cells, one thread: nanoseconds for one cell to advance one step\n", n);
        snprintf(a, sizeof a, "%d rows", strip);
        snprintf(b, sizeof b, "%d x %d", side, side);
        printf("%10s %10s %10s %10s %10s %10s\n", "row length", "row bytes", "no tiles", a, b,
               "same bits");
        uint64_t reference = 0;
        for (int i = 0; i < listed; i++) {
            Stride *len = &lens[nlens++];
            len->s = list[i];
            row_pad = list[i] - base;
            len->none = measure(n, n, n, 1, steps, reps);
            len->strip = measure(n, n, strip, 1, steps, reps);
            len->square = measure(n, side, side, 1, steps, reps);
            if (i == 0) reference = len->none.hash;
            len->same_bits = len->none.hash == reference && len->strip.hash == reference &&
                             len->square.hash == reference;
            if (!len->same_bits || len->none.drift > 1e-10 || len->strip.drift > 1e-10 ||
                len->square.drift > 1e-10) failed = 1;
            printf("%10d %10d %10.2f %10.2f %10.2f %10s\n", len->s, 8 * len->s, len->none.ns_min,
                   len->strip.ns_min, len->square.ns_min, len->same_bits ? "yes" : "NO");
            fflush(stdout);
        }
        row_pad = pad_given;
        printf("hash of the final state: %016llx\n", (unsigned long long)reference);
    }

    double drift = 0;
    for (int i = 0; i < count; i++) if (rows[i].r.drift > drift) drift = rows[i].r.drift;
    for (int i = 0; i < nlens; i++) {
        if (lens[i].none.drift > drift) drift = lens[i].none.drift;
        if (lens[i].strip.drift > drift) drift = lens[i].strip.drift;
        if (lens[i].square.drift > drift) drift = lens[i].square.drift;
    }
    for (int i = 0; i < gcount; i++) {
        if (g_none[i].drift > drift) drift = g_none[i].drift;
        if (g_tile[i].drift > drift) drift = g_tile[i].drift;
    }
    printf("\nlargest relative change of total mass, momentum or energy in any run: %.1e\n", drift);
    printf("%s\n", failed ? "FAILED: see the lines above" : "all checks passed");

    if (json_path) {
        FILE *out = fopen(json_path, "w");
        if (!out) die("cannot write the JSON file");
        fprintf(out, "{\n  \"machine\": {\"cpu\": \"%s\", \"fast_cores\": %d, \"l1d\": %lld, \"l2\": %lld, "
                     "\"l3\": %lld, \"line\": %lld, \"ram\": %lld},\n",
                m.cpu, m.fast_cores, m.l1d, m.l2, m.l3, m.line, m.ram);
        fprintf(out, "  \"build\": {\"compiler\": \"%s\", \"flags\": \"%s\"},\n", __VERSION__, BUILD_FLAGS);
        fprintf(out, "  \"layout\": {\"fields\": \"%s\", \"stagger_bytes\": %d, \"row_pad\": %d},\n",
                stagger ? "staggered" : "packed", stagger ? 8 * STAGGER : 0, row_pad);
        fprintf(out, "  \"timing\": {\"unit\": \"ns per cell per step\", \"batches\": %d, "
                     "\"cell_updates_per_batch\": %.0f},\n", reps, updates);
        fprintf(out, "  \"conservation_drift\": %.3e,\n  \"all_checks_passed\": %s,\n", drift,
                failed ? "false" : "true");
        fprintf(out, "  \"wave\": [");
        for (int i = 0; i < 3; i++) {
            fprintf(out, "%s{\"n\": %d, \"error\": %.6e, \"order\": %.4f}", i ? ", " : "", vn[i],
                    verr[i], vorder[i]);
        }
        fprintf(out, "],\n  \"grid_sweep\": [\n");
        for (int i = 0; i < gcount; i++) {
            fprintf(out, "    {\"n\": %d, \"bytes\": %.0f, \"none_min\": %.4f, \"none_med\": %.4f, "
                         "\"tile_rows\": %d, \"tile_min\": %.4f, \"tile_med\": %.4f, \"same_bits\": %s}%s\n",
                    gn[i], 8.0 * 2 * NF * (gn[i] + 2.0) * (gn[i] + 2.0) + scratch_bytes(gn[i], gn[i]),
                    g_none[i].ns_min, g_none[i].ns_med, gtile[i], g_tile[i].ns_min, g_tile[i].ns_med,
                    gsame[i] ? "true" : "false", i + 1 < gcount ? "," : "");
        }
        fprintf(out, "  ],\n  \"tile_sweep\": {\"n\": %d, \"rows\": [\n", n_main);
        for (int i = 0; i < count; i++) {
            fprintf(out, "    {\"threads\": %d, \"kind\": \"%s\", \"tx\": %d, \"ty\": %d, "
                         "\"scratch_bytes\": %.0f, \"min\": %.4f, \"med\": %.4f, \"same_bits\": %s}%s\n",
                    rows[i].threads, rows[i].kind, rows[i].tx, rows[i].ty,
                    scratch_bytes(rows[i].tx, rows[i].ty), rows[i].r.ns_min, rows[i].r.ns_med,
                    rows[i].same_bits ? "true" : "false", i + 1 < count ? "," : "");
        }
        fprintf(out, "  ]},\n  \"stride_sweep\": {\"n\": %d, \"strip_rows\": %d, \"square\": %d, \"rows\": [\n",
                n_main, rows_tall < n_main ? rows_tall : n_main, square < n_main ? square : n_main);
        for (int i = 0; i < nlens; i++) {
            fprintf(out, "    {\"row_length\": %d, \"none_min\": %.4f, \"none_med\": %.4f, "
                         "\"strip_min\": %.4f, \"strip_med\": %.4f, \"square_min\": %.4f, "
                         "\"square_med\": %.4f, \"same_bits\": %s}%s\n",
                    lens[i].s, lens[i].none.ns_min, lens[i].none.ns_med, lens[i].strip.ns_min,
                    lens[i].strip.ns_med, lens[i].square.ns_min, lens[i].square.ns_med,
                    lens[i].same_bits ? "true" : "false", i + 1 < nlens ? "," : "");
        }
        fprintf(out, "  ]}\n}\n");
        fclose(out);
        printf("wrote %s\n", json_path);
    }
    return failed;
}
