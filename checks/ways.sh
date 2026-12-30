#!/bin/sh
# Build the cache-set benchmark and run it. Arguments go to the program:
#
#   sh checks/ways.sh
#   sh checks/ways.sh --json checks/ways.results.json
set -e
cd "$(dirname "$0")/.."
CC="${CC:-cc}"
FLAGS="${CFLAGS:--O3}"
mkdir -p .cache
# shellcheck disable=SC2086
$CC -std=c11 -Wall -Wextra $FLAGS -o .cache/ways checks/ways.c
exec .cache/ways "$@"
