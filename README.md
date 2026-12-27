# WebStochastic

Where will a small bead in water be in a minute? Nobody can say. But where a thousand of them will be follows a law. This is a page to explore random motion in the browser, called **Noise Explorer**. The equations are solved in C++, compiled to WebAssembly.

**Open the page: <https://sknepneklab.github.io/WebStochastic/>**

Everything is calculated twice: with many beads that move at random (stochastic differential equations), and with the Fokker–Planck equation for their density. Both are on screen, on top of each other.

## What it does

- **Landscapes:** traps, two valleys, hills, waves, a formula of your own, or drawn with the mouse during a run.
- **First passage:** one or two targets, exact mean times, starting again, and free walks in one, two and three dimensions.
- **Noise:** white, coloured, run and tumble, a heavy bead, and noise that depends on the place, with the rules of Itô, Stratonovich, and a third one.
- **Work and heat:** drag a trap, also by hand, erase a bit, and check Jarzynski's equation and the limit of Landauer.
- **Export:** pictures, tables, settings that can be loaded again, and a short NumPy script that solves the same equations.

### Examples

| | |
|---|---|
| One bead, a thousand beads | Chance and law |
| Draw a landscape | Equilibrium depends only on the height |
| When does it arrive? | First passage, infinite mean times, and a trap for programmers |
| Escape over a barrier | Half of the noise, fifty times the time |
| Which way out? | Two doors, and the transition state |
| Start again, arrive sooner | Giving up in time helps |
| Will it ever arrive? | One, two and three dimensions |
| Noise with a memory | Coloured noise, run and tumble, inertia |
| Noise that helps | Stochastic resonance |
| Noise that depends on place | Itô or Stratonovich? |
| Drag the trap | Work, Jarzynski, Crooks, and the best way |
| Erase a bit | The limit of Landauer |
| Two temperatures | The smallest engine |
| Free exploration | |

## Running the page on your own computer

```bash
python3 -m http.server -d docs 8000
```

Then open <http://localhost:8000>. Any web server will do, but opening `docs/index.html` as a file does not work, because browsers do not load modules that way. The compiled engine is in `docs/engine`, so this needs no build.

## Layout

| Folder | Contents |
|---|---|
| `engine/src` | Beads on a line, in a plane and in space, and the Fokker–Planck equation for each |
| `engine/bindings` | The JavaScript interface |
| `engine/tests` | Tests of the engine against exact results |
| `docs` | The page, ready for GitHub Pages: plain JavaScript modules, no framework and no build step |
| `docs/assets/beads.py` | The same equations in NumPy |
| `tests` | Tests of what the guides say, of the page, and a comparison with NumPy |
| `tools` | Scripts to build and to test, and the exact errors of the methods |
| `notes` | [How it works](notes/how-it-works.md), [how it was tested](notes/validation.md) |

## Building and testing

You need CMake, a C++17 compiler, Node, Emscripten, and Python with NumPy. With Emscripten activated (`source emsdk_env.sh`), this compiles the engine and puts it into `docs/engine`:

```bash
tools/build_web.sh
```

This builds everything and runs all tests:

```bash
tools/test_all.sh
```

## Credits

**This page:** Rastko Sknepnek, University of Dundee. The methods for the beads follow the ideas of B. Leimkuhler, S. Reich and C. Matthews. The Credits tab and the guides list the papers.

## Licence

[MIT](LICENSE)
