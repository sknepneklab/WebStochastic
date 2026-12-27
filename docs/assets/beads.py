"""Beads on a line that are pushed by noise, with NumPy only.

    python3 beads.py settings.json [time]

settings.json is a file from "Save settings" on the Export tab of the Noise Explorer. The script does not use the engine of the
page. It is written down once more from the equations, to check the page and as a place to start from for a model of your own.

    white noise      dx = -U'(x) dt + sqrt(2 D) dW
    coloured noise   dx = [-U'(x) + eta] dt,   d(eta) = -eta dt / tau + sqrt(2 D) / tau dW
    two values       dx = [-U'(x) + s sqrt(D / tau)] dt,   s = +1 or -1, with correlation exp(-t / tau)
    heavy bead       dx = v dt,   m dv = [-U'(x) - v] dt + sqrt(2 D) dW

If D depends on the place, D(x) = D g(x), the drift gets a D'(x) more, with a = 0 (Ito), 1/2 (Stratonovich) or 1.
Drives, planes and free walkers in two and three dimensions are not in here.
"""
import json
import sys

import numpy as np

RULE = {"ito": 0.0, "stratonovich": 0.5, "third": 1.0}


class Landscape:
    """Force and noise from the table in the file. Outside of the table the force stays as it is at its ends."""

    def __init__(self, scene):
        table, noise = scene["table"], scene["noise"]
        self.x = np.linspace(table["from"], table["to"], len(table["energy"]))
        self.energy = np.array(table["energy"])
        slope = np.gradient(self.energy, self.x, edge_order=2)
        self.g = np.array(table["profile"]) if "profile" in table else None
        self.D = noise["strength"]
        self.drift = -slope
        if self.g is not None:
            # The method of Heun takes noise as Stratonovich does, so the rest of the rule goes into the drift
            self.drift = self.drift + (RULE[noise["rule"]] - 0.5) * self.D * np.gradient(self.g, self.x, edge_order=2)

    def force(self, x):
        return np.interp(x, self.x, self.drift)

    def width(self, x):
        """sqrt(2 D), here"""
        return np.sqrt(2 * self.D * (1.0 if self.g is None else np.interp(x, self.x, self.g)))


def ends(scene):
    """Both ends as (place, kind)"""
    s, t = scene["system"], scene["target"]
    other = "open" if s["ends"] == "open" else "wall"
    left = (t["left"], "target") if t["where"] in ("left", "both") else (s["low"], other)
    right = (t["right"], "target") if t["where"] in ("right", "both") else (s["high"], other)
    return left, right


def start(scene, land, n, rng):
    """Places at the beginning"""
    s, noise, ((low, _), (high, _)) = scene["system"], scene["noise"], ends(scene)
    if s["start"] == "even":
        return rng.uniform(low, high, n)
    if s["start"] == "equilibrium":
        x = np.linspace(low, high, 4001)
        p = np.exp(-(np.interp(x, land.x, land.energy) - land.energy.min()) / land.D)
        sums = np.concatenate([[0.0], np.cumsum(0.5 * (p[1:] + p[:-1]))])
        return np.interp(rng.uniform(0, sums[-1], n), sums, x)
    width = s["width"] if noise["kind"] == "white" else max(s["width"], 0.15 * np.sqrt(noise["strength"] * noise["memory"]))
    return s["place"] + width * rng.standard_normal(n)


def run(scene, time, step=None, seed=1):
    """Returns places, times of arrival (nan: not yet) and sides (-1 or 1; 0: not yet)."""
    if scene["system"]["space"] != "line" or scene["drive"]["kind"] != "none":
        raise SystemExit("This script is for beads on a line without a drive.")
    rng, land, noise = np.random.default_rng(seed), Landscape(scene), scene["noise"]
    n, kind, D, tau = scene["system"]["beads"], noise["kind"], noise["strength"], noise["memory"]
    (low, low_kind), (high, high_kind) = ends(scene)
    steps = max(1, int(round(time / (step or scene["method"]["step"]))))
    h, reset, between = time / steps, scene["target"]["reset"] if scene["target"]["where"] != "none" else 0.0, scene["method"]["between"]
    x = start(scene, land, n, rng)
    if kind == "coloured":
        push = np.sqrt(D / tau) * rng.standard_normal(n)
    elif kind == "telegraph":
        push = np.sqrt(D / tau) * rng.choice([-1.0, 1.0], n)
    elif kind == "inertia":
        push = np.sqrt(D / tau) * rng.standard_normal(n)                      # this is the speed
    arrived, side, on = np.full(n, np.nan), np.zeros(n, int), np.arange(n)    # `on`: numbers of the beads on their way

    for k in range(steps):
        a = x[on]
        turn = np.ones(len(on))
        if kind == "white":
            kick = np.sqrt(h) * rng.standard_normal(len(on))
            f, s = land.force(a), land.width(a)
            guess = a + h * f + s * kick
            b = a + 0.5 * h * (f + land.force(guess)) + 0.5 * (s + land.width(guess)) * kick
        elif kind == "inertia":                                               # BAOAB of Leimkuhler and Matthews
            v, keep = push[on], np.exp(-h / tau)
            v = v + 0.5 * h * land.force(a) / tau
            b = a + 0.5 * h * v
            v = keep * v + np.sqrt(D / tau * (1 - keep * keep)) * rng.standard_normal(len(on))
            b = b + 0.5 * h * v
            push[on] = v + 0.5 * h * land.force(b) / tau
        else:
            old, keep = push[on], np.exp(-h / tau)
            if kind == "coloured":
                new = keep * old + np.sqrt(D / tau * (1 - keep * keep)) * rng.standard_normal(len(on))
            else:
                new = np.where(rng.random(len(on)) < 0.5 * (1 - keep), -old, old)
            push[on] = new
            f = land.force(a)
            guess = a + h * (f + 0.5 * (old + new))
            b = a + h * (0.5 * (f + land.force(guess)) + 0.5 * (old + new))

        gone = np.zeros(len(on), int)
        for place, what, way in ((low, low_kind, -1), (high, high_kind, 1)):
            if what == "wall":
                out = way * (b - place) > 0
                b = np.where(out, 2 * place - b, b)
                turn = np.where(out, -turn, turn)
            elif what == "target":
                hit = way * (b - place) >= 0
                if between and kind == "white":                               # there and back within the step
                    s = land.width(a)
                    hit |= rng.random(len(on)) < np.exp(-2 * np.maximum(0, way * (place - a)) * np.maximum(0, way * (place - b)) / (s * s * h))
                gone = np.where(hit & (gone == 0), way, gone)
        if kind == "inertia":
            push[on] *= turn
        if reset > 0:
            back = rng.random(len(on)) < -np.expm1(-reset * h)
            m = int(back.sum())                                                # at some moment of the step; then it goes on from there
            b[back] = again = start(scene, land, m, rng)
            if kind == "white":
                b[back] += land.width(again) * np.sqrt(h * rng.random(m)) * rng.standard_normal(m)
        x[on] = b
        done = gone != 0
        if done.any():
            arrived[on[done]], side[on[done]] = (k + 0.5) * h, gone[done]
            on = on[~done]
            if len(on) == 0:
                break
    return x, arrived, side


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    with open(sys.argv[1]) as file:
        scene = json.load(file)
    x, arrived, side = run(scene, float(sys.argv[2]) if len(sys.argv) > 2 else 10.0)
    here = side == 0
    if scene["target"]["where"] != "none":
        print(f"{np.sum(~here)} of {len(x)} beads have arrived, {np.mean(side > 0):.1%} at the right. Their mean time is {np.nanmean(arrived):.4g}.")
    if here.any():
        print(f"{here.sum()} beads on the line: mean place {x[here].mean():.4g}, standard deviation {x[here].std():.4g}")
        part, edges = np.histogram(x[here], bins=30, density=True)
        for p, a, b in zip(part, edges[:-1], edges[1:]):
            print(f"{0.5 * (a + b):8.3f} {p:8.4f} " + "#" * int(round(50 * p / part.max())))
