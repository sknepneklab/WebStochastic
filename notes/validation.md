# How it was tested

`tools/test_all.sh` builds everything and runs all tests. Once everything is built, the tests take about a minute on a laptop.

## The engine against exact results

`engine/tests/test_engine.cpp` makes 220 checks. They pass natively and as WebAssembly. Among them are:

- **Free walks** in one, two and three dimensions, and the share that ever finds the target in three: its radius divided by the distance.
- **Escape** over barriers of 2, 4 and 6 *kT*: 5.129, 17.316 and 80.91 from an integral. The backward equation, the density followed in time, and beads agree.
- **Two targets:** side and mean time, with and without a push.
- **Starting again:** mean time (exp(*L*√(*r*/*D*)) − 1)/*r*. The density in the end is right to 8 · 10⁻⁶ with white noise, and to 3 · 10⁻⁴ with run and tumble.
- **Memory:** the width in a trap for coloured noise, run and tumble, and heavy beads.
- **Methods:** the error in equilibrium of all four, with steps of 0.01, is the one in [how it works](how-it-works.md).
- **Work** on a trap: mean, variance, Jarzynski's equation, the least work, and a trap that gets stiffer and back.
- **Noise that depends on the place:** the density for all three rules.
- **Two temperatures:** the torque −*c*(*D<sub>x</sub>* − *D<sub>y</sub>*)/*k*.

## Beads against density

On the page, both can be compared at any time. The tests do it for eleven more cases with an independent program: `docs/assets/beads.py` moves 100,000 beads with NumPy, and `tests/compare.py` compares them with the density of the engine. The shares of beads in 20 parts of the line agree within what chance allows, which is 0.1 to 0.4%.

This comparison found a fault. Beads that start again were put exactly on the start at the end of a step, which made a small false spike in the density. It is repaired.

## What the guides say

`tests/physics.mjs` uses the settings of the buttons in the guides:

| | |
|---|---|
| Mean time to the target, with a wall | 1.5 |
| Without a wall | no mean time; the share on its way falls as 1/√*t* |
| Escape with *D* = 1 and 0.5 | 17.3 and 875 |
| Best rate for starting again, and its time | 2.54 and 1.544 |
| Two dimensions, after a time of a million | 1 of 11 is on the way |
| Three dimensions | half of them never arrive |
| Answer to a wave for *D* = 0.6, 1, 1.8, 3, 7 | 0.06, 0.19, 0.35, 0.26, 0.12 |
| Work to erase a bit in a time of 5, 20, 80 | 1.58, 0.96, 0.75 (ln 2 = 0.69) |
| The same with a weak push | 0.27, but 35% are still at the left |
| Drift over waves on a slope | 0.3039, as in the exact formula |

## The page

`tests/page.mjs` runs the worker without a browser: all buttons of all guides, every graph with and without data, changes during a run, saving and loading, and what has to be refused.

In a browser (Chromium only) these were tried: all examples and tabs, the tools for the landscape, the target and the trap, light and dark colours, a narrow screen, saving and loading. On the laptop where the page was made, most examples run at 80 to 120 frames per second. Erasing a bit is the slowest one, with 20 to 40.

## What was not tested

- **Published numerical results were not repeated.** The comparisons are with exact formulas and with a second program.
- **Arrivals of beads with a memory** have no exact result here. Beads, density and the second program agree.
- **A round target in a plane** is taken as flat for the crossing between two steps. This is good if steps are short compared with its radius.
- **The density for a heavy bead** close to a wall, beyond the comparison with beads.
- Other browsers, real touch screens, and slow computers.
