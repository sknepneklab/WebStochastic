# How it works

Every run is calculated twice. Many beads move at random, each on its own, and the Fokker–Planck equation moves their density. The two share only the landscape and the noise. If they agree on screen, both are probably right.

## Units

The friction is 1. So the strength of the noise *D* is also the temperature *kT*, energies are in the same unit, and

d*x* = −*U*′(*x*) d*t* + √(2*D*) d*W*.

## Beads

### Which method, and why

Leimkuhler, Reich and Matthews build methods from parts that can be solved exactly, and judge them by the averages that come out, not by single paths. Four methods are compared here in this way. For one step, the mean over the noise is an integral, so a step becomes a matrix, and its powers give the exact error without any random number. The example is *U* = 4(*x*² − 1)² with *D* = 1:

| Method | Step | ⟨*x*²⟩ in equilibrium | Mean place at 0.1 (exact −0.621334) | Mean time over the barrier |
|---|---|---|---|---|
| Euler, Maruyama | 0.005 | −0.68% | −0.628231 | −2.5% |
| | 0.0025 | −0.33% | −0.624838 | −1.1% |
| **Heun** | 0.005 | −0.10% | −0.621295 | **+0.016%** |
| | 0.0025 | −0.023% | **−0.621331** | **+0.013%** |
| Drift, noise, drift | 0.005 | −0.036% | −0.621450 | −0.41% |
| | 0.0025 | −0.009% | −0.621361 | −0.10% |
| Leimkuhler, Matthews | 0.005 | **+0.002%** | −0.620349 | – |
| | 0.0025 | **+0.0005%** | −0.620887 | – |

`tools/scheme_errors.py` makes this table.

- **Leimkuhler and Matthews** is by far the best one in equilibrium, for the same work as Euler. On the way there it is only of first order. It uses the noise of two steps, so a bead does not have a well-defined place at the time when it arrives.
- **Heun** is of second order for everything, and by far the best one for arrival times. These are what this page is about, so it is the usual method.
- All four can be chosen on the Noise tab.

Heavy beads move with **BAOAB**: half a push, half a way, friction and noise exactly, half a way, half a push. Coloured noise is an Ornstein–Uhlenbeck process, and it is drawn exactly together with its integral over the step. For run and tumble, the moments of the turns are exact.

If the noise depends on the place, beads move in a new variable *y* with d*y* = d*x*/√*D*(*x*). In it the noise is the same everywhere, and all of the above holds. The rule (Itô, Stratonovich, or the third one) is then only another landscape.

### Arrivals between two steps

A bead can touch the target within a step and be back at its end. Between two known ends, a path is a Brownian bridge, and it touches a target at the distances *a* and *b* with the probability exp(−*ab*/(*D*Δ*t*)). So this is drawn as well, and so is the moment of the first touch, from its exact distribution. Without this, arrival times have an error that shrinks only as √Δ*t*:

| Mean time out of an interval of length 1 (exact 0.125) | Δ*t* = 0.01 | 0.003 | 0.001 |
|---|---|---|---|
| looking only at the end of each step | 0.167 | 0.148 | 0.139 |
| with the bridge | 0.125 | 0.125 | 0.124 |

Over flat ground this is exact for steps of any length. In a landscape, the force within a step is taken as constant for this purpose only.

### Free walkers in one, two and three dimensions

In one and in three dimensions, the probability to touch a round target within a step is known exactly, for a step of any length. In three dimensions this is because *r* times the density behaves as in one dimension. In two there is no such formula. There, steps become short close to the target. Far away and at late times steps become long, and so a run can reach a time of a million.

## The Fokker–Planck equation

**In space**, the line is cut into 400 cells or more. The flow between two cells is the exact flow of a steady state between their centres (Scharfetter and Gummel). So the equilibrium is exact, whatever the cells, and so is a steady flow over a barrier. Beyond an open side, cells become longer and longer, up to 100,000 times the width of the picture.

**In time**, exp(*t L*) is replaced by a fraction of two polynomials of second and third degree. It is of fifth order, and it damps what is too fast for it. With partial fractions this needs one real and one complex tridiagonal system.

**Starting again** at a rate *r* is a source at one place. Its effect during a step, the integral of exp(*s L*) over the step, has the same partial fractions with other numbers. So it is calculated in the same way and with the same order. What is lost by the uniform loss is given back exactly.

**In a plane** there are 128 × 128 cells, and half a step along *x*, a step along *y*, and half a step along *x* follow each other.

**With a memory**, the density depends on two variables: the place, and the noise at this moment or the speed. Moves along the place look back to where everything came from, in the sum of all that is to the left, with polynomials of fifth degree. This keeps the sum and never gives a negative density. The noise itself changes as a chain of cells with the right equilibrium. Run and tumble has edges that are infinitely sharp, so it gets 2400 cells.

**Mean arrival times and sides** ("exact" on the page) do not come from a run. They solve the equation backwards in time, which is one tridiagonal system. This also gives the curves in the graphs that compare runs.

## Work and heat

The work on a bead is the change of its energy when the landscape changes while the bead stays where it is. The landscape changes at the beginning and at the end of each step, and stays in between. The heat is what is left over. The free energy comes from Jarzynski's equation. Its mean depends on rare beads, so the page says that it scatters.

The way with least work holds for a trap of constant stiffness: a jump, constant speed, and a jump (Schmiedl and Seifert).

## Outside of the picture

If a side is open, beads can leave the picture and come back. The landscape goes on for six times the width of the picture, or until it is too high for any bead. If a bead gets beyond that, the run ends with a message. Over even ground there is no such limit.

## The page

Plain JavaScript modules, without a framework. The engine runs in a worker, so the page never waits for it. A frame never takes much longer than 40 ms. The same settings give the same run, bead by bead.

| | |
|---|---|
| `docs/js/scene.js` | All settings, their limits, and what makes a new start necessary |
| `docs/js/landscape.js` | The landscapes, and typed formulas |
| `docs/js/build.js` | From settings to the engine |
| `docs/js/worker.js` | Runs the engine |
| `docs/js/app.js` | The state of the page, and all that can be done to it |
| `docs/js/view/` | The three pictures |
| `docs/js/ui/graphs.js` | The graphs |
| `docs/examples/` | One file for each example, with its guide |

A new example is one more file in `docs/examples` and a line in `index.js`. The tests then try all of its buttons.
