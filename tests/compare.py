"""Compares the Fokker-Planck equation of the engine with beads from the NumPy script of the page.

    node tests/compare.mjs folder && python3 tests/compare.py folder/*.json

The cases do not depend on each other. tools/test_all.sh runs several at the same time.
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "docs" / "assets"))
sys.dont_write_bytecode = True
from beads import run  # noqa: E402

BEADS = 100000


def compare(path):
    case = json.loads(path.read_text())
    case["scene"]["system"]["beads"] = n = BEADS
    x, _, side = run(case["scene"], case["time"], 0.002)
    cells, edges = np.array(case["density"][1:-1]), np.array(case["edges"])       # the first and the last number are what has arrived
    whole = np.concatenate([[0.0], np.cumsum(cells)])
    if case["scene"]["noise"]["kind"] == "telegraph":
        # Its density has edges that are infinitely sharp. So the sums up to each place are compared, and one cell to the side is allowed.
        places, one = np.sort(x), edges[1] - edges[0]
        before, after = np.searchsorted(places, edges - one) / n, np.searchsorted(places, edges + one) / n
        wrong = np.max(np.maximum(before - whole, whole - after))
        good = wrong < 1.95 / np.sqrt(n) and abs(places.mean() - np.sum(cells * (edges[1:] + edges[:-1])) / 2) < 5 * places.std() / np.sqrt(n) + 0.0005
        print(f"{'ok     ' if good else 'FAILED '} {path.stem}: sums differ by {max(wrong, 0):.4f} at most, one cell of {one:.4f} aside", flush=True)
        return good
    # Twenty places that divide the beads on the line into parts of about the same size, and both ends
    places = np.interp(np.linspace(0, whole[-1], 21), whole, edges)
    want = np.array([case["left"], case["right"], *np.diff(np.interp(places, edges, whole))])
    have = np.array([np.mean(side < 0), np.mean(side > 0), *(np.histogram(x[side == 0], places)[0] / n)])
    # What chance allows, and a little for the length of the steps
    error = np.hypot(np.sqrt(np.maximum(want * (1 - want), 1e-9) / n), 0.003 * np.maximum(want, 0.02))
    worst, wrong = np.max(np.abs(have - want) / error), np.max(np.abs(have - want))
    good = worst < 4.5 and abs(whole[-1] + want[0] + want[1] - 1) < 1e-3
    print(f"{'ok     ' if good else 'FAILED '} {path.stem}: shares of beads differ by {wrong:.4f} at most, which is {worst:.1f} times the expected error", flush=True)
    return good


if __name__ == "__main__":
    good = [compare(Path(name)) for name in sys.argv[1:]]
    sys.exit(0 if good and all(good) else 1)
