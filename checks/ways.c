// ways.c: how many arrays can a loop read in step before the cache gives out?
//
// A cache is divided into sets, and an address can live only in the set that
// its low bits name. A set holds a fixed number of lines, its "ways". If a
// loop reads more arrays in step than a set has ways, and the arrays lie a
// whole multiple of (sets * line size) apart, then every read lands in one
// set and pushes out a line the loop still needs.
//
// The program times one loop:
//
//     for each i:  for each of K streams:  read stream[i]
//
// The K streams start `spacing` bytes apart in one block of memory that fits
// in the second-level cache. The address of each read depends on the value of
// the read before it, so the processor cannot start a read early, and the time
// of a read is the time the cache takes to answer. It prints that time
//
//   1. against K, for streams spaced 16 KB apart and 17 KB apart
//   2. against the spacing, for 12 streams, in steps of 1 KB
//   3. against the spacing, for 16 streams, in steps of 8 bytes past 16 KB
//
// Build and run:  sh checks/ways.sh
// By hand:        cc -std=c11 -O3 -o ways checks/ways.c
// Options:        --spacing B   the spacing of table 1, in bytes (default 16384)
//                 --streams K   the stream count of table 2 (default 12)
//                 --json FILE   also write the results as JSON

#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#if defined(__APPLE__)
#include <pthread.h>
#include <pthread/qos.h>
#endif

#define MAX_STREAMS 16
#define LENGTH 32768       // words read from each stream in one pass, 256 KB
#define MAX_SPACING 49152  // bytes
#define READS 4e7          // reads in one timed batch
#define REPS 5

static double now(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + 1e-9 * (double)ts.tv_nsec;
}

// Read `length` words from each of k streams, in step. `mask` is zero, but
// the compiler cannot know that, so each address waits for the sum so far.
static uint64_t read_in_step(const uint64_t *const *stream, int k, int length, int passes,
                             uint64_t mask) {
    uint64_t acc = 0;
    for (int p = 0; p < passes; p++) {
        for (int i = 0; i < length; i++) {
            for (int s = 0; s < k; s++) acc += stream[s][(uint64_t)i + (acc & mask)];
        }
    }
    return acc;
}

static volatile uint64_t sink, zero;

// Nanoseconds for one read, fastest of REPS batches.
static double time_reads(const uint64_t *block, int k, int spacing) {
    const uint64_t *stream[MAX_STREAMS];
    for (int s = 0; s < k; s++) stream[s] = block + (size_t)s * (size_t)spacing / 8;
    const int passes = (int)(READS / ((double)k * LENGTH)) + 1;
    sink = read_in_step(stream, k, LENGTH, 2, zero);
    double best = 1e30;
    for (int r = 0; r < REPS; r++) {
        const double t0 = now();
        sink = read_in_step(stream, k, LENGTH, passes, zero);
        const double ns = 1e9 * (now() - t0) / ((double)passes * k * LENGTH);
        if (ns < best) best = ns;
    }
    return best;
}

int main(int argc, char **argv) {
    int spacing = 16384, streams = 12;
    const char *json_path = NULL;
    for (int a = 1; a < argc; a++) {
        if (!strcmp(argv[a], "--spacing") && a + 1 < argc) spacing = atoi(argv[++a]);
        else if (!strcmp(argv[a], "--streams") && a + 1 < argc) streams = atoi(argv[++a]);
        else if (!strcmp(argv[a], "--json") && a + 1 < argc) json_path = argv[++a];
        else {
            fprintf(stderr, "usage: ways [--spacing BYTES] [--streams K] [--json FILE]\n");
            return 2;
        }
    }
    if (spacing < 1024 || spacing + 1024 > MAX_SPACING || spacing % 8 || streams < 1 ||
        streams > MAX_STREAMS) {
        fprintf(stderr, "error: --spacing must be a multiple of 8 from 1024 to %d, --streams 1 to %d\n",
                MAX_SPACING - 1024, MAX_STREAMS);
        return 2;
    }
#if defined(__APPLE__)
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
#endif

    // One block that holds the last stream at the widest spacing.
    const size_t words = (size_t)(MAX_STREAMS - 1) * MAX_SPACING / 8 + LENGTH;
    void *memory = NULL;
    if (posix_memalign(&memory, 65536, words * 8)) return 2;
    uint64_t *block = memory, x = 88172645463325252ull;
    for (size_t i = 0; i < words; i++) {
        x ^= x << 13, x ^= x >> 7, x ^= x << 17;
        block[i] = x;
    }

    const int apart = spacing + 1024;
    double same[MAX_STREAMS + 1], off[MAX_STREAMS + 1], scan[MAX_SPACING / 1024 + 1];
    printf("nanoseconds for one read, K streams read in step\n");
    printf("%8s %14s %14s\n", "streams", "spaced", "spaced");
    printf("%8s %12d B %12d B\n", "", spacing, apart);
    for (int k = 1; k <= MAX_STREAMS; k++) {
        same[k] = time_reads(block, k, spacing);
        off[k] = time_reads(block, k, apart);
        printf("%8d %14.3f %14.3f\n", k, same[k], off[k]);
        fflush(stdout);
    }

    printf("\nnanoseconds for one read, %d streams read in step\n", streams);
    printf("%10s %10s\n", "spacing", "one read");
    const int kb_top = MAX_SPACING / 1024;
    for (int kb = 1; kb <= kb_top; kb++) {
        scan[kb] = time_reads(block, streams, kb * 1024);
        printf("%7d KB %10.3f\n", kb, scan[kb]);
        fflush(stdout);
    }

    const int fine[] = {0, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 512};
    const int nfine = (int)(sizeof fine / sizeof fine[0]);
    double near[16];
    printf("\nnanoseconds for one read, %d streams read in step\n", MAX_STREAMS);
    printf("%12s %10s\n", "spacing", "one read");
    for (int i = 0; i < nfine; i++) {
        near[i] = time_reads(block, MAX_STREAMS, spacing + fine[i]);
        printf("%6d + %3d %10.3f\n", spacing, fine[i], near[i]);
        fflush(stdout);
    }

    if (json_path) {
        FILE *out = fopen(json_path, "w");
        if (!out) return 2;
        fprintf(out, "{\n  \"unit\": \"ns per read\",\n  \"stream_words\": %d,\n", LENGTH);
        fprintf(out, "  \"by_streams\": {\"spacing\": %d, \"spacing_apart\": %d, \"rows\": [\n", spacing, apart);
        for (int k = 1; k <= MAX_STREAMS; k++) {
            fprintf(out, "    {\"streams\": %d, \"same\": %.4f, \"apart\": %.4f}%s\n", k, same[k], off[k],
                    k < MAX_STREAMS ? "," : "");
        }
        fprintf(out, "  ]},\n  \"by_spacing\": {\"streams\": %d, \"rows\": [\n", streams);
        for (int kb = 1; kb <= kb_top; kb++) {
            fprintf(out, "    {\"spacing\": %d, \"ns\": %.4f}%s\n", kb * 1024, scan[kb], kb < kb_top ? "," : "");
        }
        fprintf(out, "  ]},\n  \"near_spacing\": {\"streams\": %d, \"rows\": [\n", MAX_STREAMS);
        for (int i = 0; i < nfine; i++) {
            fprintf(out, "    {\"spacing\": %d, \"ns\": %.4f}%s\n", spacing + fine[i], near[i],
                    i + 1 < nfine ? "," : "");
        }
        fprintf(out, "  ]}\n}\n");
        fclose(out);
        printf("wrote %s\n", json_path);
    }
    free(memory);
    return 0;
}
