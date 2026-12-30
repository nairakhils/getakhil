#!/bin/sh
# Build the tile benchmark and run it. Arguments go to the program:
#
#   sh checks/tiles.sh --quick
#   sh checks/tiles.sh --json checks/tiles.results.json
#
# CC and CFLAGS can be set from outside. On an x86 machine add -march=native:
#
#   CFLAGS="-O3 -march=native -ffp-contract=off" sh checks/tiles.sh
set -e
cd "$(dirname "$0")/.."
CC="${CC:-cc}"
FLAGS="${CFLAGS:--O3 -ffp-contract=off}"
mkdir -p .cache
# shellcheck disable=SC2086
$CC -std=c11 -Wall -Wextra $FLAGS -DBUILD_FLAGS="\"$FLAGS\"" -o .cache/tiles checks/tiles.c -lm -lpthread
exec .cache/tiles "$@"
