/* This file is part of WebStochastic. Beads on a line, in a landscape, with several kinds of noise. */

#pragma once

#include "model.hpp"
#include "sheet.hpp"

namespace webstochastic
{
  enum class Scheme { Heun, Splitting, Leimkuhler, Euler };
  enum class Start { Point, Equilibrium, Even };
  enum class End { Wall, Open, Target };

  /** Something from outside that changes with time. It adds a0 + a1 x + a2 x^2 to the landscape.
      Wave: strength, period.
      Trap: from centre c0 and stiffness k0 to c1 and k1 in the time T, then a rest. best: with the least work.
      Bit:  the landscape is E x^4 - 2 E b x^2 + E b^2 - f x. The barrier goes down, a force pushes, the barrier comes back, the force goes.
      Hand: a trap with stiffness k0, whose centre follows the mouse. */
  struct Drive
  {
    enum Kind { None, Wave, Trap, Bit, Hand } kind = None;
    double strength = 0.0, period = 1.0;
    double c0 = 0.0, k0 = 1.0, c1 = 0.0, k1 = 1.0, duration = 1.0, rest = 0.0;
    bool best = false, back = false, again = false;
    double barrier = 0.0, force = 0.0;
  };

  struct LineSetup
  {
    double lo = -2.0, hi = 2.0;                               // what is in the picture
    double left = -2.0, right = 2.0;                          // where beads can be
    End left_end = End::Wall, right_end = End::Wall;
    double u0 = -2.0, u1 = 2.0;                               // where the landscape is given
    Vec landscape;
    Vec profile;                                              // D at the same places as a part of D. Empty: the same everywhere
    double rule = 0.0;                                        // 0 Ito, 1/2 Stratonovich, 1 the third
    double D = 1.0;
    Motion motion = Motion::White;
    double memory = 1.0;                                      // time for which the noise lasts, or the mass
    int beads = 1000, cells = 400, seed = 1;
    Start start = Start::Point;
    double place = 0.0, width = 0.0;
    double reset = 0.0;                                       // rate of starting again
    double dt = 0.002;
    int every = 8;                                            // steps in a tick
    bool grows = false;                                       // ticks become longer with time, only for beads that feel no force
    bool between = true;                                      // look for arrivals between two steps
    Scheme scheme = Scheme::Heun;
    Drive drive;
  };

  /** Work done in one stage of a protocol, on every bead */
  struct Run { bool back;  double time;  std::vector<float> work; };

  class Line : public Model
  {
  public:
    explicit Line(const LineSetup& setup);
    /** Other settings for the same beads. Cells, ends, kind of noise and number of beads have to stay as they are. */
    void change(const LineSetup& setup);
    void hand(double centre) { _wanted = centre; }

    int dimensions() const override { return 1; }
    void positions(std::vector<float>& out) const override;
    void density(std::vector<float>& out) const override;       // with the parts that have arrived first and last
    const Vec& edges() const { return _edges; }
    std::map<std::string, double> numbers() const override;
    /** Mean time of the first arrival and part that arrives at the right, where they are known without waiting */
    Arrival theory() const;
    std::vector<float> work() const { return {_work.begin(), _work.end()}; }
    std::vector<Run> take_runs() { return std::exchange(_runs, {}); }

  protected:
    void tick() override;
    bool sane() const override;

  private:
    /** a0 + a1 x + a2 x^2 */
    struct Push { double a0 = 0.0, a1 = 0.0, a2 = 0.0; };
    /** Numbers that belong to the length of a step */
    struct Step { double h, noise, keep, shake, carry, own, shared; };
    struct Outcome { bool gone = false, right = false;  double when = 0.0; };

    /** The force as a table with cubic pieces. Outside of it the force stays as it is at the ends. */
    struct Table
    {
      double x0 = 0.0, per = 1.0;                             // first place, and pieces per length
      int n = 1;
      Vec p;
      double operator()(double x) const
      {
        const double s = std::clamp((x - x0) * per, 0.0, static_cast<double>(n));
        const int i = std::min(static_cast<int>(s), n - 1);
        const double u = s - i, *c = &p[4 * i];
        return c[0] + u * (c[1] + u * (c[2] + u * c[3]));
      }
    };
    static Table make_table(double x0, double x1, const Vec& f);

    LineSetup _s;
    Spline _u, _phi, _profile, _place, _way;                   // landscape, exponent of the equilibrium, D(x)/D, x(y) and y(x)
    bool _bent = false;                                        // D depends on the place, so beads are kept in y = integral of (D(x)/D)^(-1/2)
    Table _table;
    double _l = 0.0, _r = 0.0;                                 // ends for the beads, in y
    double _stiffness = 0.0;                                   // well below 1 if the steps are short enough

    Vec _x, _z, _from, _work, _energy;                         // place, what the noise or the velocity is, start, work, energy at the start of a stage
    std::vector<float> _shown;
    int _alive = 0;
    Step _full{};

    Vec _edges, _cells, _begin;                                // _cells: arrived left, cells, arrived right
    Vec _again;                                                // what has started again during a step, where it is at the end
    double _again_all = 1.0;
    Propagator _propagator;
    double _prepared = -1.0;
    Sheet _sheet;

    // Protocol
    Push _push;
    double _centre = 0.0, _wanted = 0.0;                       // of the trap in a hand
    int _stage = 0;                                            // 0 there, 1 rest, 2 back, 3 rest, 4 over
    double _in_stage = 0.0, _stage_time = 0.0;
    std::vector<Run> _runs;

    void prepare(bool fresh);
    Step make_step(double h) const;
    double energy(double x, const Push& p) const { return _u(x) + p.a0 + x * (p.a1 + x * p.a2); }
    double force(double x, const Push& p) const { return _table(x) - p.a1 - 2.0 * p.a2 * x; }
    double folded(double x, bool& turned) const;
    double folded_force(double x, const Push& p) const;
    double flow(double x, double t, const Push& p) const;
    Outcome advance(int i, const Step& s, const Push& p);
    Outcome land(int i, const Step& s, const Push& p, double g);
    int glide(int i, int from, int n);
    void arrive(int i, int k, const Outcome& out);
    Outcome move(int i, double h, const Push& p);
    Push push_at(double after) const;
    void begin_stage(int stage);
    void next_stage();
    void prepare_cells(const Push& p, double t);
    Vec equilibrium(const Push& p) const;
    void place_beads(bool everything);
    double sample(const Vec& cells, const Push& p);
    double birth();
    double first_memory();
    double fall() const;
    double stiffness() const;
  };
}
