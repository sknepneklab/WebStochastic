/* This file is part of WebStochastic. Tests of the engine against exact results. Random numbers always start in the same way, so a
   test that passes once does so again.

     engine_tests [group ...] */

#include <math.h>

#include <algorithm>
#include <chrono>
#include <cstdio>
#include <numeric>

#include "line.hpp"
#include "plane.hpp"
#include "space.hpp"

using namespace webstochastic;

namespace
{
  int passed = 0, failed = 0;
  bool loud = false;
  void ok(bool good, const std::string& what)
  {
    if (good) passed++;
    else
    {
      failed++;
      std::printf("  FAILED %s\n", what.c_str());
    }
  }
  std::string text(double x) { char s[40];  std::snprintf(s, sizeof s, "%.7g", x);  return s; }
  void near(double a, double b, double within, const std::string& what)
  {
    if (loud) std::printf("    %-70s %14.7g  exact %14.7g  allowed %.2g\n", what.c_str(), a, b, within);
    ok(std::fabs(a - b) <= within, what + ": " + text(a) + " instead of " + text(b));
  }
  template <typename F> bool refused(F f) { try { f(); } catch (const std::invalid_argument&) { return true; }  return false; }

  /** The landscape as the page gives it: on 801 places, a little beyond the picture */
  LineSetup line(double lo, double hi, const Function& u)
  {
    LineSetup s;
    const double more = 0.1 * (hi - lo);
    s.lo = s.left = lo;
    s.hi = s.right = hi;
    s.u0 = lo - more;
    s.u1 = hi + more;
    for (int i = 0; i <= 800; i++) s.landscape.push_back(u(s.u0 + (s.u1 - s.u0) * i / 800.0));
    return s;
  }
  Function well(double barrier) { return [barrier](double x) { return barrier * (x * x - 1.0) * (x * x - 1.0); }; }
  Function trap(double k) { return [k](double x) { return 0.5 * k * x * x; }; }
  double flat(double) { return 0.0; }
  void until(Model& m, double time) { while (m.time() < time - 1e-9) if (!m.run(1)) throw std::runtime_error(m.message()); }

  struct Mean { double mean, error; };
  Mean mean_of(const Vec& x)
  {
    double a = 0.0, b = 0.0;
    for (double v : x) { a += v;  b += v * v; }
    a /= x.size();
    return {a, std::sqrt((b / x.size() - a * a) / x.size())};
  }
  Vec times(const Model& m) { Vec t;  for (std::size_t i = 0; i < m.arrivals().size(); i += 2) t.push_back(m.arrivals()[i]);  return t; }
  Vec places(const Model& m) { std::vector<float> x;  m.positions(x);  return {x.begin(), x.end()}; }
  std::vector<float> cells(const Model& m) { std::vector<float> p;  m.density(p);  return p; }

  // ----------------------------------------------------------------------------------------------------------- foundations

  void randoms()
  {
    Random r(1);
    const int n = 4000000;
    double m[7] = {}, tail = 0;
    for (int i = 0; i < n; i++)
    {
      const double x = r.normal();
      double p = 1;
      for (double& a : m) { a += p;  p *= x; }
      tail += std::fabs(x) > 4.0;
    }
    for (int k = 1; k < 7; k++) near(m[k] / n, k == 2 ? 1 : k == 4 ? 3 : k == 6 ? 15 : 0, 4.5 * std::sqrt((k == 1 ? 1 : k == 2 ? 2 : k == 3 ? 15 : k == 4 ? 96 : k == 5 ? 945 : 10170) / double(n)), "normal numbers, moment " + std::to_string(k));
    near(tail / n, std::erfc(4 / M_SQRT2), 4 * std::sqrt(std::erfc(4 / M_SQRT2) / n), "beyond four standard deviations");
    Vec g(1000000);
    for (double& x : g) x = r.inverse_gaussian(1.7, 0.6);
    const Mean a = mean_of(g);
    near(a.mean, 1.7, 4 * a.error, "inverse Gaussian, mean");
    // The moment of the first touch, in one large step of a free walk: exact at any part of it
    const double D = 0.7, h = 3.0, b = 1.1;
    Vec t;
    for (int i = 0; i < 1000000; i++)
    {
      const double y = b - std::sqrt(2 * D * h) * r.normal();
      if (r.uniform() < touched(b, y, D * h)) t.push_back(h * moment(b, y, D * h, r));
    }
    for (double at : {0.1, 0.3, 1.0, 2.0, 3.0}) near(std::count_if(t.begin(), t.end(), [&](double x) { return x <= at; }) / 1e6, std::erfc(b / std::sqrt(4 * D * at)), 0.002, "one step of 3, arrived by " + text(at));
  }

  void splines()
  {
    Vec f, g;
    const int n = 200, m = 96;
    for (int i = 0; i <= n; i++) f.push_back(std::sin(-3 + 6.0 * i / n));
    const Spline s(-3, 3, f);
    double a = 0, b = 0;
    for (double x = -2.5; x < 2.5; x += 0.0137) { a = std::max(a, std::fabs(s(x) - std::sin(x)));  b = std::max(b, std::fabs(s.slope(x) - std::cos(x))); }
    near(a, 0, 1e-8, "a sine, value");
    near(b, 0, 2e-6, "a sine, slope");
    near(s(5), s(3) + 2 * s.slope(3), 1e-9, "straight on outside");
    for (int j = 0; j <= m; j++) for (int i = 0; i <= m; i++) g.push_back(std::sin(-3 + 6.0 * i / m) * std::exp(0.3 * (-3 + 6.0 * j / m)));
    const Spline2 s2(-3, 3, g, m);
    double worst = 0, slopes = 0;
    for (double x = -2.3; x < 2.3; x += 0.171) for (double y = -2.3; y < 2.3; y += 0.193)
    {
      double gx, gy;
      worst = std::max(worst, std::fabs(s2(x, y, gx, gy) - std::sin(x) * std::exp(0.3 * y)));
      slopes = std::max({slopes, std::fabs(gx - std::cos(x) * std::exp(0.3 * y)), std::fabs(gy - 0.3 * std::sin(x) * std::exp(0.3 * y))});
    }
    near(worst, 0, 1e-6, "in two dimensions, value");
    near(slopes, 0, 2e-5, "in two dimensions, slopes");
  }

  void cells_in_time()                                        // the propagator
  {
    Chain c{Vec(49), Vec(49)};
    Random r(3);
    for (int i = 0; i < 49; i++) { c.up[i] = 1 + r.uniform();  c.down[i] = 1 + r.uniform(); }
    auto after = [&](double dt, int n) { Vec p(50, 0.0);  p[20] = 1;  Propagator g;  g.prepare(c, dt);  for (int i = 0; i < n; i++) g.apply(p.data());  return p; };
    const Vec best = after(0.005, 400);
    Vec error;
    for (double dt : {0.4, 0.2, 0.1}) { const Vec p = after(dt, std::lround(2 / dt));  double e = 0;  for (int i = 0; i < 50; i++) e = std::max(e, std::fabs(p[i] - best[i]));  error.push_back(e); }
    near(std::log2(error[0] / error[1]), 5, 0.5, "order of the propagator");
    near(std::log2(error[1] / error[2]), 5, 0.3, "order of the propagator, shorter steps");
    const Vec far = after(1e7, 1);
    Vec eq(50, 1.0);
    for (int i = 0; i < 49; i++) eq[i + 1] = eq[i] * c.up[i] / c.down[i];
    const double sum = std::accumulate(eq.begin(), eq.end(), 0.0);
    double e = 0;
    for (int i = 0; i < 50; i++) e = std::max(e, std::fabs(far[i] - eq[i] / sum));
    near(e, 0, 1e-5, "one giant step ends in the equilibrium");
    near(std::accumulate(best.begin(), best.end(), 0.0), 1, 1e-10, "nothing gets lost");
  }

  void density()                                              // Fokker-Planck on a line, without looking at the beads
  {
    LineSetup s = line(-2.4, 2.4, well(4));
    s.beads = 1;
    s.place = -1;
    Line a(s);
    until(a, 400);
    const Vec& x = a.edges();
    const auto p = cells(a);
    double z = 0, e = 0;
    for (double y = -2.4; y < 2.4; y += 1e-4) z += 1e-4 * std::exp(-well(4)(y + 5e-5));
    for (std::size_t i = 0; i + 1 < x.size(); i++) { const double m = 0.5 * (x[i] + x[i + 1]), h = x[i + 1] - x[i];  e = std::max(e, std::fabs(p[i + 1] / h - std::exp(-well(4)(m)) / z)); }
    near(e, 0, 2e-3, "Boltzmann in a double well");

    s = line(-6, 6, trap(1));
    s.beads = 1;
    s.place = 2;
    Line b(s);
    until(b, 1.008);
    const double t = b.time();
    near(b.numbers()["cells_mean"], 2 * std::exp(-t), 2e-4, "a trap, mean");
    near(b.numbers()["cells_spread"], std::sqrt(-std::expm1(-2 * t)), 2e-4, "a trap, width");

    // Exact mean times of escape, from integrals
    auto exact = [](double barrier, double x0, double to) { const double g = 1e-4;  double inner = 0, sum = 0;  for (double y = -3; y < to - g / 2; y += g) { const double w = g * std::exp(-well(barrier)(y + g / 2));  if (y > x0 - g / 2) sum += g * std::exp(well(barrier)(y + g / 2)) * (inner + w / 2);  inner += w; }  return sum; };
    for (double barrier : {2., 4., 6.}) for (double to : {0.0, 1.0})
    {
      LineSetup c = line(-2.4, 2.4, well(barrier));
      c.beads = 1;
      c.place = -1;
      c.right = to;
      c.right_end = End::Target;
      Line l(c);
      near(l.theory().time / exact(barrier, -1, to), 1, 1e-4, "mean time over " + text(barrier) + " kT to " + text(to));
      if (barrier > 4) continue;
      double T = 0, before = 1;
      while (before > 1e-7) { const double t0 = l.time();  l.run(4);  const double now = 1 - l.numbers()["right"];  T += (l.time() - t0) * (before + now) / 2;  before = now; }
      near(T / exact(barrier, -1, to), 1, 3e-4, "the same, followed in time");
    }
  }

  // -------------------------------------------------------------------------------------------------------------- arrivals

  void free_walk()                                            // steps that grow, a target, an open end
  {
    LineSetup s = line(-3, 1, flat);
    s.right_end = End::Target;
    s.left_end = End::Open;
    s.place = 0;
    s.beads = 100000;
    s.grows = true;
    s.D = 0.5;
    Line l(s);
    until(l, 1000);
    const Vec t = times(l);
    for (double at : {0.05, 0.3, 1., 10., 100., 900.}) near(std::count_if(t.begin(), t.end(), [&](double x) { return x <= at; }) / 1e5, std::erfc(1 / std::sqrt(4 * 0.5 * at)), 0.0055, "arrived by " + text(at));
    near(l.numbers()["right"], std::erfc(1 / std::sqrt(2 * l.time())), 2e-4, "the same from the cells, after 1000");
    ok(l.theory().time < 0, "the mean time is infinite");
    s.landscape.assign(801, 0.0);
    for (int i = 0; i <= 800; i++) s.landscape[i] = -0.8 * i * (s.u1 - s.u0) / 800;    // pushed to the target
    s.beads = 40000;
    Line d(s);
    until(d, 60);
    const Mean m = mean_of(times(d));
    near(d.theory().time, 1 / 0.8, 1e-3, "with a force: distance over speed");
    near(m.mean, 1 / 0.8, 4 * m.error, "with a force: beads");
  }

  void escape()
  {
    for (double dt : {0.004, 0.002})
    {
      LineSetup s = line(-2.4, 2.4, well(4));
      s.beads = 20000;
      s.place = -1;
      s.right = 1;
      s.right_end = End::Target;
      s.dt = dt;
      Line l(s);
      while (l.numbers()["alive"] > 0) l.run(50);
      const Mean m = mean_of(times(l));
      near(m.mean, 17.3162, 3.5 * m.error, "beads over 4 kT with steps of " + text(dt));
    }
    // The middle of an interval, with and without a look between the steps
    for (bool between : {true, false})
    {
      LineSetup s = line(0, 1, flat);
      s.left_end = s.right_end = End::Target;
      s.place = 0.5;
      s.beads = 100000;
      s.dt = 0.002;
      s.between = between;
      Line l(s);
      while (l.numbers()["alive"] > 0) l.run(5);
      const Mean m = mean_of(times(l));
      if (between) near(m.mean, 0.125, 4 * m.error, "out of an interval");
      else ok(m.mean > 0.14, "without a look between the steps it is too long: " + text(m.mean));
    }
  }

  void two_ends()
  {
    for (double f : {0., 2., -4.})
    {
      LineSetup s = line(0, 1, [f](double x) { return -f * x; });
      s.left_end = s.right_end = End::Target;
      s.place = 0.3;
      s.beads = 60000;
      s.dt = 0.0005;
      Line l(s);
      while (l.numbers()["alive"] > 0) l.run(5);
      const double right = f == 0 ? 0.3 : std::expm1(-0.3 * f) / std::expm1(-f), time = f == 0 ? 0.5 * 0.3 * 0.7 : (right - 0.3) / f;
      double n = 0;
      for (std::size_t i = 1; i < l.arrivals().size(); i += 2) n += l.arrivals()[i];
      near(n / 60000, right, 4 * std::sqrt(right * (1 - right) / 60000), "beads that leave at the right, force " + text(f));
      near(l.theory().right, right, 1e-5, "the same from the cells");
      near(l.numbers()["right"], right, 1e-4, "and followed in time");
      const Mean m = mean_of(times(l));
      near(m.mean, time, 4 * m.error, "mean time");
      near(l.theory().time, time, 1e-5, "mean time from the cells");
    }
  }

  void resetting()
  {
    for (double rate : {0.5, 2.54, 12.})
    {
      LineSetup s = line(-3, 1, flat);
      s.left_end = End::Open;
      s.right_end = End::Target;
      s.place = 0;
      s.reset = rate;
      s.beads = 40000;
      s.dt = 0.004;
      s.every = 4;
      Line l(s);
      double T = 0, before = 1;
      while (l.numbers()["alive"] > 0) { const double t = l.time();  l.run(2);  const double now = 1 - l.numbers()["right"];  T += (l.time() - t) * (before + now) / 2;  before = now; }
      const double exact = std::expm1(std::sqrt(rate)) / rate;
      const Mean m = mean_of(times(l));
      near(l.theory().time, exact, 3e-3 * exact, "starting again at the rate " + text(rate));
      near(m.mean, exact, 4 * m.error, "beads");
      near(T, exact, 5e-3 * exact, "followed in time");
    }
  }

  void restarts()
  {
    // In the end, free beads that start again have the density a exp(-a |x|) / 2. Every tick is as long as in the examples, or longer.
    for (Motion motion : {Motion::White, Motion::Telegraph}) for (int every : {8, 25})
    {
      const double r = 2.5, tau = 0.3, a = motion == Motion::White ? std::sqrt(r) : std::sqrt(r * (r + 1 / tau) * tau);
      const std::string name = std::string(motion == Motion::White ? "white" : "two values") + ", ticks of " + text(every * 0.002) + ": ";
      LineSetup s = line(-6, 6, flat);
      s.left_end = s.right_end = End::Open;
      s.place = 0;
      s.motion = motion;
      s.memory = tau;
      s.cells = motion == Motion::White ? 600 : 1200;
      s.reset = r;
      s.beads = 40000;
      s.dt = 0.002;
      s.every = every;
      Line l(s);
      until(l, 6);
      std::vector<float> cells, x;
      const Vec& edges = l.edges();
      l.density(cells);
      l.positions(x);
      std::sort(x.begin(), x.end());
      auto exact = [&](double y) { return y < 0 ? 0.5 * std::exp(a * y) : 1 - 0.5 * std::exp(-a * y); };
      double sum = cells[0], worst = 0, beads = 0;
      for (std::size_t i = 0; i + 1 < edges.size(); i++)
      {
        sum += cells[i + 1];
        worst = std::max(worst, std::fabs(sum - exact(edges[i + 1])));
      }
      for (std::size_t i = 0; i < x.size(); i++) beads = std::max(beads, std::fabs((i + 0.5) / x.size() - exact(x[i])));
      near(sum, 1, 1e-5, name + "nothing is lost");
      near(worst, 0, motion == Motion::White ? 3e-4 : 4e-3, name + "density of those that start again");
      near(beads, 0, 0.0098, name + "beads that start again");
    }
  }

  // ----------------------------------------------------------------------------------------------------------------- noise

  void memory()                                               // coloured noise and inertia against exact results
  {
    for (Motion motion : {Motion::Coloured, Motion::Telegraph, Motion::Inertia}) for (double tau : {0.2, 1.0})
    {
      const std::string name = std::string(motion == Motion::Coloured ? "coloured" : motion == Motion::Telegraph ? "two values" : "inertia") + ", " + text(tau) + ": ";
      const double D = 0.8;
      LineSetup s = line(-5, 5, trap(1));
      s.motion = motion;
      s.memory = tau;
      s.D = D;
      s.beads = 40000;
      s.place = 0;
      s.width = 0.3;
      s.dt = 0.01;
      s.every = 4;
      Line l(s);
      until(l, 12);
      auto n = l.numbers();
      const double var = motion == Motion::Inertia ? D : D / (1 + tau);
      near(n["spread"] * n["spread"], var, 0.03 * var, name + "beads in a trap");
      near(n["cells_spread"] * n["cells_spread"], var, 0.004 * var, name + "cells in a trap");
      if (motion == Motion::Inertia) near(n["speed"] * n["speed"], D / tau, 0.03 * D / tau, name + "speed");
      s = line(-8, 8, flat);
      s.motion = motion;
      s.memory = tau;
      s.D = D;
      s.beads = 40000;
      s.place = 0;
      s.width = 0.3;
      s.dt = 0.01;
      s.every = 4;
      Line f(s);
      until(f, 2);
      const double away = 2 * D * (2 + tau * std::expm1(-2 / tau));
      n = f.numbers();
      near(n["away"], away, 0.03 * away, name + "free, beads");
      near(n["cells_spread"] * n["cells_spread"], away + 0.09, 0.004 * away, name + "free, cells");
    }
  }

  /** Largest distance between the sums of beads and cells up to some place, times the square root of the number of beads. It is below 2
      in 999 of 1000 cases if both are the same. Where the density is infinite, the place can be wrong by a cell. */
  double distance(const Line& l, bool infinite = false)
  {
    Vec x = places(l);
    x.erase(std::remove_if(x.begin(), x.end(), [](double a) { return std::isnan(a); }), x.end());
    std::sort(x.begin(), x.end());
    const auto p = cells(l);
    const Vec& e = l.edges();
    double all = 0, sum = 0, worst = 0;
    for (std::size_t i = 1; i + 1 < p.size(); i++) all += p[i];
    for (std::size_t i = 0; i + 1 < e.size(); i++) 
    {
      sum += p[i + 1] / all;
      auto beads = [&](std::size_t k) { return (std::lower_bound(x.begin(), x.end(), e[std::min(k, e.size() - 1)]) - x.begin()) / double(x.size()); };
      worst = std::max(worst, infinite ? std::max(beads(i) - sum, sum - beads(i + 2)) : std::fabs(sum - beads(i + 1)));
    }
    return worst * std::sqrt(x.size());
  }

  void agree()                                                // beads and cells, where nothing is known exactly
  {
    struct Case { std::string name;  Motion motion;  double memory, time;  bool target; };
    for (const Case& c : {Case{"white", Motion::White, 1, 1.5, true}, Case{"coloured", Motion::Coloured, 0.5, 2, true}, Case{"two values", Motion::Telegraph, 0.04, 1, false}, Case{"inertia", Motion::Inertia, 0.5, 2, true}})
    {
      LineSetup s = line(-2.2, 2.2, [](double x) { return 2 * (x * x - 1) * (x * x - 1) - 0.4 * x; });
      s.motion = c.motion;
      s.memory = c.memory;
      s.beads = 60000;
      s.place = -1;
      s.width = 0.15;
      s.dt = 0.002;
      s.every = 8;
      if (c.target) { s.right = 0.8;  s.right_end = End::Target; }
      Line l(s);
      until(l, c.time);
      near(distance(l, c.motion == Motion::Telegraph), 0, 2.0, c.name + ": beads and cells in a double well");
      if (c.target) near(l.numbers()["right"], 1 - l.numbers()["alive"] / 60000, 0.007, c.name + ": arrived");
    }
  }

  void placed()                                               // noise that depends on the place
  {
    for (double rule : {0., 0.5, 1.})
    {
      LineSetup s = line(0, 1, flat);
      s.profile.resize(801);
      for (int i = 0; i <= 800; i++) s.profile[i] = 0.2 + 0.8 * std::clamp(s.u0 + (s.u1 - s.u0) * i / 800, -0.1, 1.1);
      s.rule = rule;
      s.beads = 30000;
      s.place = 0.5;
      s.dt = 0.001;
      Line l(s);
      until(l, 0.12);
      near(distance(l), 0, 2.0, "rule " + text(rule) + ": beads and cells on the way");
      until(l, 3);
      near(distance(l), 0, 2.0, "rule " + text(rule) + ": in the end");
      const auto p = cells(l);
      const int n = static_cast<int>(p.size()) - 2;
      near(p[n] / p[1], std::pow((0.2 + 0.8 * (1 - 0.5 / n)) / (0.2 + 0.8 * 0.5 / n), rule - 1), 2e-3, "rule " + text(rule) + ": both ends");
    }
  }

  void schemes()
  {
    // Large steps on purpose. The errors are those of notes/how-it-works.md, within the noise of the beads.
    double x2 = 0, z = 0;
    for (double x = -3; x < 3; x += 1e-4) { const double w = std::exp(-well(4)(x));  z += w;  x2 += w * x * x; }
    x2 /= z;
    for (Scheme scheme : {Scheme::Heun, Scheme::Splitting, Scheme::Leimkuhler, Scheme::Euler})
    {
      LineSetup s = line(-2.4, 2.4, well(4));
      s.scheme = scheme;
      s.start = Start::Equilibrium;
      s.beads = 20000;
      s.dt = 0.01;
      Line l(s);
      Vec a;
      until(l, 2);
      for (int k = 0; k < 100; k++) { l.run(1);  double sum = 0;  for (double x : places(l)) sum += x * x;  a.push_back(sum / 20000); }
      const double off = mean_of(a).mean / x2 - 1;
      const double known = scheme == Scheme::Heun ? -0.0051 : scheme == Scheme::Splitting ? -0.0014 : scheme == Scheme::Leimkuhler ? 0.0001 : -0.0151;
      near(off, known, 0.0025, "error in equilibrium with steps of 0.01, scheme " + std::to_string(static_cast<int>(scheme)));
    }
  }

  // -------------------------------------------------------------------------------------------------------- driven from outside

  void waves()
  {
    LineSetup s = line(-2.4, 2.4, [](double x) { return x * x * x * x / 4 - x * x / 2; });
    s.D = 0.12;
    s.drive.kind = Drive::Wave;
    s.drive.strength = 0.12;
    s.drive.period = 40;
    s.start = Start::Equilibrium;
    s.beads = 20000;
    s.dt = 0.01;
    Line l(s);
    double most = 0;
    for (double t = 5; t < 80; t += 5) { until(l, t);  most = std::max(most, std::fabs(l.numbers()["mean"]));  near(l.numbers()["mean"], l.numbers()["cells_mean"], 0.025, "mean place at " + text(t)); }
    ok(most > 0.3, "the beads follow the wave: " + text(most));
    // Linear response in a trap is exact: x = A Re exp(i w t) / (k + i w)
    s = line(-5, 5, trap(2));
    s.beads = 1;
    s.place = 0;
    s.dt = 0.005;
    s.drive.kind = Drive::Wave;
    s.drive.strength = 1.5;
    s.drive.period = 3;
    Line t(s);
    const double w = 2 * M_PI / 3;
    for (double at : {9., 10., 11.}) { until(t, at);  const double T = t.time();  near(t.numbers()["cells_mean"], 1.5 * (2 * std::cos(w * T) + w * std::sin(w * T)) / (4 + w * w), 6e-4, "a trap that is pushed, at " + text(at)); }
  }

  void drag(double T)                                         // work on a trap that is moved in the time T
  {
    for (bool best : {false, true})
    {
      LineSetup s = line(-5, 8, flat);
      s.drive.kind = Drive::Trap;
      s.drive.c1 = 3;
      s.drive.duration = T;
      s.drive.best = best;
      s.drive.rest = 9;
      s.start = Start::Equilibrium;
      s.beads = 100000;
      s.dt = 0.005;
      s.every = 4;
      Line l(s);
      until(l, T + 0.5);
      const auto runs = l.take_runs();
      ok(runs.size() == 1 && !runs[0].back, "one run is over");
      const Vec w(runs[0].work.begin(), runs[0].work.end());
      const Mean m = mean_of(w);
      const double exact = best ? 9 / (T + 2) : 9 / (T * T) * (T + std::expm1(-T));
      double e = 0;
      for (double x : w) e += std::exp(-x);
      const std::string name = std::string(best ? "least work" : "even speed") + " in " + text(T) + ": ";
      near(m.mean, exact, 4 * m.error, name + "mean work");
      near(m.error * m.error * w.size() / 2, exact, 0.02 * exact, name + "half of its variance");
      near(e / w.size(), 1, 4 * std::sqrt(std::expm1(2 * exact) / w.size()) + 0.01, name + "Jarzynski");
      until(l, T + 9);
      near(l.numbers()["work"] - l.numbers()["gained"], exact, 0.02 * exact, name + "after a rest all of it has become heat");
    }
  }
  void drag_fast() { drag(1); }
  void drag_slowly() { drag(4); }

  void stiffer()                                              // stiffness from 1 to 4 and back. The free energy changes by ln(4) / 2.
  {
    LineSetup s = line(-6, 6, flat);
    s.drive.kind = Drive::Trap;
    s.drive.k1 = 4;
    s.drive.duration = 0.5;
    s.drive.rest = 4;
    s.drive.back = true;
    s.start = Start::Equilibrium;
    s.beads = 100000;
    s.dt = 0.004;
    Line l(s);
    until(l, 0.52);
    auto r = l.take_runs();
    double e = 0, b = 0;
    for (double x : r[0].work) e += std::exp(-x);
    near(-std::log(e / r[0].work.size()), 0.5 * std::log(4), 0.01, "a trap that gets stiffer: free energy");
    // Half way through, the width follows from d<xx>/dt = 2 - 2 k <xx>
    until(l, 5.1);
    r = l.take_runs();
    ok(r.size() == 1 && r[0].back, "and the way back");
    for (double x : r[0].work) b += std::exp(-x);
    near(-std::log(b / r[0].work.size()), -0.5 * std::log(4), 0.01, "free energy on the way back");
    near(l.numbers()["cells_spread"], l.numbers()["spread"], 0.01, "width of beads and cells");
    double q = 1, t = 0;
    s.beads = 1;
    Line m(s);
    until(m, 0.4);
    for (; t < m.time() - 1e-9; t += 1e-5) q += 1e-5 * (2 - 2 * (1 + 3 * (t + 5e-6) / 0.512) * q);
    near(m.numbers()["cells_spread"], std::sqrt(q), 1e-3, "width on the way");
  }

  void bits()
  {
    LineSetup s = line(-2.2, 2.2, [](double x) { return 8 * x * x * x * x; });
    s.drive.kind = Drive::Bit;
    s.drive.barrier = 8;
    s.drive.force = 5;
    s.drive.duration = 20;
    s.drive.rest = 0.5;
    s.start = Start::Equilibrium;
    s.beads = 20000;
    s.dt = 0.002;
    Line l(s);
    near(l.numbers()["mean"], 0, 0.03, "a bit is 0 or 1 at the beginning");
    until(l, 9);
    near(distance(l), 0, 2.0, "beads and cells on the way");
    until(l, 20.1);
    const auto r = l.take_runs();
    const Mean m = mean_of(Vec(r[0].work.begin(), r[0].work.end()));
    near(m.mean, 0.92, 0.04, "work for a slow one");
    ok(m.mean > std::log(2), "more than ln 2");
    const Vec x = places(l);
    ok(std::count_if(x.begin(), x.end(), [](double a) { return a > 0; }) > 0.99 * x.size(), "the bit is 1 in the end");
  }

  // ------------------------------------------------------------------------------------------------------ in the plane and in space

  PlaneSetup plane(double half, const std::function<double(double, double)>& u)
  {
    PlaneSetup s;
    s.half = half;
    s.u = 1.1 * half;
    s.points = 120;
    for (int j = 0; j <= 120; j++) for (int i = 0; i <= 120; i++) s.landscape.push_back(u(s.u * (i / 60.0 - 1), s.u * (j / 60.0 - 1)));
    return s;
  }

  void gyrator()
  {
    PlaneSetup s = plane(5, [](double x, double y) { return (x * x + y * y) / 2 + 0.6 * x * y; });
    s.Dy = 0.2;
    s.beads = 40000;
    s.dt = 0.01;
    s.every = 4;
    s.width = 0.3;
    Plane p(s);
    until(p, 14);
    auto n = p.numbers();
    near(n["xx"], 1.3375, 0.04, "gyrator, xx");
    near(n["yy"], 0.5375, 0.016, "gyrator, yy");
    near(n["xy"], -0.5625, 0.02, "gyrator, xy");
    near(n["turning"], -0.48, 0.03, "gyrator, beads turn");
    near(n["cells_turning"], -0.48, 0.002, "gyrator, cells turn");
    double sum = 0;
    for (float x : p.current(4)) sum += std::fabs(x);
    s.Dy = 1;
    s.even = true;
    Plane q(s);
    until(q, 14);
    near(q.numbers()["cells_turning"], 0, 1e-6, "one temperature, nothing turns");
    double still = 0;
    for (float x : q.current(4)) still += std::fabs(x);
    ok(still < 1e-3 * sum, "and nothing flows: " + text(still / sum));
  }

  void disc()                                                 // a round target in a plane
  {
    PlaneSetup s = plane(2, [](double, double) { return 0.0; });
    s.target = true;
    s.radius = 0.4;
    s.even = true;
    s.beads = 20000;
    s.dt = 0.002;
    Plane p(s);
    for (double t : {0.2, 1., 4.}) { until(p, t);  near(p.numbers()["left"], 1 - p.numbers()["alive"] / 20000, 0.012, "arrived by " + text(t)); }
    s = plane(2, [](double x, double y) { return 3 * (x * x - 1) * (x * x - 1) + 2 * y * y; });
    s.x = -1;
    s.width = 0.1;
    s.target = true;
    s.tx = 1;
    s.radius = 0.3;
    s.beads = 20000;
    s.dt = 0.002;
    Plane q(s);
    for (double t : {2., 6., 12.}) { until(q, t);  near(q.numbers()["left"], 1 - q.numbers()["alive"] / 20000, 0.012, "over a pass, arrived by " + text(t)); }
  }

  void dimensions()
  {
    for (int d : {1, 2, 3})
    {
      SpaceSetup s;
      s.dimensions = d;
      s.beads = 60000;
      s.distance = 2.5;
      Space m(s);
      const std::string name = std::to_string(d) + " dimensions, arrived by ";
      until(m, d == 2 ? 300 : 3000);
      const Vec t = times(m);
      auto exact = [&](double at) {
        const double e = std::erfc(1.5 / std::sqrt(4 * at));
        if (d == 1) return e;
        if (d == 3) return e / 2.5;
        double sum = -M_PI / 2 * std::log(2.5) / 60;          // Carslaw and Jaeger, in w = ln u, with the part below w = -60
        for (double w = -60; w < 5; w += 0.002) { const double u = std::exp(w);  sum += 0.002 * std::exp(-at * u * u) * (j0(2.5 * u) * y0(u) - y0(2.5 * u) * j0(u)) / (j0(u) * j0(u) + y0(u) * y0(u)); }
        return 1 + 2 / M_PI * sum;
      };
      for (double at : {0.3, 1., 5., 30., 200.}) near(std::count_if(t.begin(), t.end(), [&](double x) { return x <= at; }) / 60000.0, exact(at), 0.007, name + text(at));
      near(m.numbers()["left"], exact(m.time()), d == 2 ? 2e-3 : 5e-4, name + text(m.time()) + ", cells");
    }
  }

  void refusals()
  {
    LineSetup s = line(-2, 2, flat);
    auto with = [&](auto change) { LineSetup t = s;  change(t);  return refused([&] { Line l(t); }); };
    ok(!with([](LineSetup&) {}), "a good one");
    ok(with([](LineSetup& t) { t.place = 3; }), "a start outside");
    ok(with([](LineSetup& t) { t.beads = 0; }), "no beads");
    ok(with([](LineSetup& t) { t.landscape[5] = GONE; }), "a landscape with a hole");
    ok(with([](LineSetup& t) { t.D = 0; }), "no noise");
    ok(with([](LineSetup& t) { t.start = Start::Equilibrium;  t.left_end = End::Open; }), "no equilibrium without walls");
    ok(with([](LineSetup& t) { t.motion = Motion::Coloured;  t.drive.kind = Drive::Wave; }), "coloured noise and a wave");
    Line l(s);
    LineSetup t = s;
    t.D = 2;
    l.change(t);
    t.beads = 7;
    ok(refused([&] { l.change(t); }), "another number of beads needs a new start");
    s = line(-2, 2, [](double x) { return 500 * x * x * x * x; });
    s.dt = 0.1;
    Line wild(s);
    ok(wild.numbers()["stiffness"] > 1 && l.numbers()["stiffness"] < 0.01, "a step that is much too long is noticed");
  }
}

int main(int argc, char** argv)
{
  const std::vector<std::pair<std::string, void (*)()>> groups = {{"randoms", randoms}, {"splines", splines}, {"cells", cells_in_time}, {"density", density}, {"free", free_walk}, {"escape", escape}, {"ends", two_ends}, {"resetting", resetting}, {"restarts", restarts},
    {"memory", memory}, {"agree", agree}, {"placed", placed}, {"schemes", schemes}, {"waves", waves}, {"fast", drag_fast}, {"slow", drag_slowly}, {"stiffer", stiffer}, {"bits", bits}, {"gyrator", gyrator}, {"disc", disc}, {"dimensions", dimensions}, {"refusals", refusals}};
  std::vector<std::string> wanted;
  for (int i = 1; i < argc; i++) if (std::string(argv[i]) == "--loud") loud = true; else wanted.push_back(argv[i]);
  for (const auto& [name, run] : groups)
  {
    if (!wanted.empty() && std::find(wanted.begin(), wanted.end(), name) == wanted.end()) continue;
    const int before = failed;
    const auto start = std::chrono::steady_clock::now();
    try { run(); } catch (const std::exception& e) { ok(false, name + ": " + e.what()); }
    std::printf("%s %s (%.1f s)\n", failed == before ? "ok     " : "FAILED ", name.c_str(), std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count());
  }
  std::printf("%d checks passed, %d failed\n", passed, failed);
  return failed ? 1 : 0;
}
