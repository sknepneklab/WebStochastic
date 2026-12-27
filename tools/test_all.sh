#!/bin/bash
# Builds the engine natively and as WebAssembly and runs all tests, several at a time.
#
#   tools/test_all.sh [--no-build]
#
# Needs CMake, a C++17 compiler, Node, Emscripten (source emsdk_env.sh first), and Python with NumPy. JOBS sets how many
# tests run at the same time (default 6), and PYTHON which Python is used (default python3).

set -euo pipefail
cd "$(dirname "$0")/.."
export JOBS="${JOBS:-6}" PYTHON="${PYTHON:-python3}" OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
export logs=$(mktemp -d "${TMPDIR:-/tmp}/webstochastic.XXXXXX")
trap 'rm -rf "$logs"' EXIT

if [ "${1:-}" != "--no-build" ]; then
  native() { cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build --parallel "$JOBS"; }
  native > "$logs/native" 2>&1 & one=$!
  tools/build_web.sh > "$logs/web" 2>&1 & two=$!
  wait $one || { cat "$logs/native"; exit 1; }
  wait $two || { cat "$logs/web"; exit 1; }
fi

part() {                                       # name, command and its arguments
  log="$logs/$(echo "$1" | tr -c 'a-zA-Z0-9\n' '_')"
  if "${@:2}" > "$log" 2>&1; then echo "ok      $1"; else echo "FAILED  $1"; grep -i 'fail\|error' "$log" | head; exit 1; fi
}
compare() { node tests/compare.mjs "$logs/compare" "$1" && "$PYTHON" tests/compare.py "$logs/compare/$1.json"; }
export -f part compare
{
  # The long ones first
  for group in slow fast restarts memory stiffer; do printf 'engine: %s\0engine\0%s\0' "$group" "$group"; done
  for group in coloured_arriving arriving heavy telegraph coloured third reshaped slope white doors again; do printf 'NumPy: %s\0compare\0%s\0' "$group" "$group"; done
  for group in bit drag memory arrive escape help find sides turn place waves again one; do printf 'physics: %s\0physics\0%s\0' "$group" "$group"; done
  for group in placed gyrator bits disc escape agree waves schemes resetting dimensions free ends density cells randoms splines refusals; do printf 'engine: %s\0engine\0%s\0' "$group" "$group"; done
  for group in buttons graphs running commands far saving refusals texts files; do printf 'page: %s\0page\0%s\0' "$group" "$group"; done
} | xargs -0 -n 3 -P "$JOBS" bash -c 'case "$1" in
  engine) part "$0" ./build/engine_tests "$2" ;;
  compare) part "$0" compare "$2" ;;
  *) part "$0" node "tests/$1.mjs" "$2" ;;
esac' && echo "all tests passed" || { echo "some tests FAILED"; exit 1; }
