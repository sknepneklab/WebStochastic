#!/bin/sh
# Run the groups of engine tests side by side. The program is the first argument. JOBS sets how many run at the same time.
cd "$(dirname "$0")/.."
OUT=$(mktemp -d "${TMPDIR:-/tmp}/webstochastic.XXXXXX")
# The slow groups come first, so that none of them is left over at the end
(echo '{"slow", {"fast", {"stiffer", {"restarts", {"dimensions",' | grep -o '{"[a-z]*"'; grep -o '{"[a-z]*", [a-z_]*}' engine/tests/test_engine.cpp ) | cut -d'"' -f2 | awk '!seen[$0]++' | xargs -P ${JOBS:-6} -I{} sh -c "$* {} > $OUT/{} 2>&1 || true"
cat "$OUT"/* | grep -v "checks passed"
cat "$OUT"/* | awk '/checks passed/ {p += $1; f += $4} END {print p " checks passed, " f " failed"; exit f > 0 || p == 0}'
