"""Exact errors of the methods for dx = -U'(x) dt + sqrt(2 D) dW, without any random number.

    python3 tools/scheme_errors.py [euler | heun | splitting | leimkuhler]

The mean over the noise of one step is an integral. So one step is a matrix, and its powers say what an endless number of beads
would do. The example is U = 4 (x^2 - 1)^2 with D = 1. For each length of the steps, the script prints

  1. the error of <x^2> in equilibrium,
  2. the mean place at the time 0.1 for a start at -0.3 (exact: -0.621334),
  3. the error of the mean time from -1 to a target at 1, with crossings between two steps taken into account.

For Leimkuhler and Matthews, the places are those halfway to the next step, and 3 does not apply. This takes about a minute.
"""
import sys

import numpy as np

E, D = 4.0, 1.0
NOISE = np.linspace(-7, 7, 281)
WEIGHT = np.exp(-NOISE**2 / 2) / np.exp(-NOISE**2 / 2).sum()


def U(x):
    return E * (x * x - 1) ** 2


def force(x):
    return -4 * E * x * (x * x - 1)


def flow(x, t):
    a = force(x)
    b = force(x + t / 2 * a)
    c = force(x + t / 2 * b)
    return x + t / 6 * (a + 2 * b + 2 * c + force(x + t * c))


def step(name, x, dt):
    """Where a step ends, for each start and each value of the noise"""
    kick = np.sqrt(2 * D * dt) * NOISE[None, :]
    x = x[:, None]
    if name == "euler":
        return x + dt * force(x) + kick
    if name == "heun":
        return x + dt / 2 * (force(x) + force(x + dt * force(x) + kick)) + kick
    if name == "splitting":
        return flow(flow(x, dt / 2) + kick, dt / 2)
    return x + dt * force(x + kick / 2) + kick  # leimkuhler, seen halfway between two values of the noise


def matrix(grid, ends, weights):
    """Mean of a function at the ends, from its values on the grid: interpolation with six points"""
    n, h = len(grid), grid[1] - grid[0]
    s = np.clip((ends - grid[0]) / h, 0, n - 1 - 1e-9)
    first = np.clip(np.floor(s).astype(int) - 2, 0, n - 6)
    u, rows, M = s - first, np.arange(len(ends))[:, None] * np.ones_like(first), np.zeros((len(ends), n))
    for k in range(6):
        w = np.ones_like(u)
        for j in range(6):
            if j != k:
                w = w * (u - j) / (k - j)
        np.add.at(M, (rows, first + k), w * weights)
    return M


def exact_time(target):
    y = np.linspace(-3, target, 400001)
    h, w = y[1] - y[0], np.exp(-U(y))
    g = (np.exp(U(y)) * (np.cumsum(w) * h - h / 2 * (w + w[0])))[y >= -1 - 1e-12] / D
    return h * (g.sum() - (g[0] + g[-1]) / 2)


x = np.linspace(-3, 3, 200001)
square = (x * x * np.exp(-U(x))).sum() / np.exp(-U(x)).sum()
for name in sys.argv[1:] or ["euler", "heun", "splitting", "leimkuhler"]:
    for dt in (0.01, 0.005, 0.0025, 0.00125):
        grid = np.linspace(-2.4, 2.4, 961)
        ends = np.clip(step(name, grid, dt), -2.4, 2.4)
        P = matrix(grid, ends, np.broadcast_to(WEIGHT, ends.shape))
        seen = grid**2
        if name == "leimkuhler":
            seen = ((grid[:, None] + np.sqrt(2 * D * dt) * NOISE[None, :] / 2) ** 2 * WEIGHT).sum(1)
        late = (np.linalg.matrix_power(P, 2**14) @ seen)[480]
        place = (np.linalg.matrix_power(P, round(0.1 / dt)) @ grid)[np.argmin(abs(grid + 0.3))]
        text = f"{name:10s} step {dt:.5f}   <x^2> {100 * (late / square - 1):+8.4f}%   place {place:.6f}"
        if name != "leimkuhler":
            grid = np.linspace(-2.4, 1, 801)
            ends = step(name, grid, dt)
            left, after = np.maximum(1 - grid[:, None], 0), np.maximum(1 - ends, 0)
            P = matrix(grid, np.clip(ends, -2.4, 1), -np.expm1(-left * after / (D * dt)) * WEIGHT)
            time = np.linalg.solve(np.eye(801) - P, np.ones(801)) * dt - dt / 2
            text += f"   time to arrive {100 * (np.interp(-1, grid, time) / exact_time(1) - 1):+7.3f}%"
        print(text, flush=True)
