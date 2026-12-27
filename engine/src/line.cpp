/* This file is part of WebStochastic.

   One step of a bead without memory, with the force f and the noise g = sqrt(2 D h) R:

     Heun         p = x + f(x) h + g,   x' = x + (f(x) + f(p)) h / 2 + g
     Splitting    half a step downhill without noise, all of the noise, half a step downhill
     Leimkuhler   x' = x + f(x) h + sqrt(2 D h) (R + R') / 2, where R' is used again in the next step
     Euler        x' = x + f(x) h + g

   With coloured noise, g is the exact integral of the noise over the step. With inertia, steps are those of BAOAB.
   notes/how-it-works.md has the errors of all of them. */

#include "line.hpp"

#include <numeric>
#include <utility>

namespace webstochastic
{
  Line::Table Line::make_table(double x0, double x1, const Vec& f)
  {
    const int n = static_cast<int>(f.size()) - 1;
    Table t{x0, n / (x1 - x0), n, Vec(4 * n)};
    const Vec c = spline_coefficients(f.data(), n + 1);
    for (int i = 0; i < n; i++)
    {
      const double a = c[i], b = c[i + 1], d = c[i + 2], e = c[i + 3];
      t.p[4 * i] = (a + 4.0 * b + d) / 6.0;
      t.p[4 * i + 1] = (d - a) / 2.0;
      t.p[4 * i + 2] = (a - 2.0 * b + d) / 2.0;
      t.p[4 * i + 3] = (e - a + 3.0 * (b - d)) / 6.0;
    }
    return t;
  }

  Line::Line(const LineSetup& setup) : _s(setup)
  {
    if (_s.beads < 1 || _s.beads > 200000) throw std::invalid_argument("There can be between 1 and 200000 beads.");
    if (!(_s.right > _s.left)) throw std::invalid_argument("The left end has to be to the left of the right end.");
    if (_s.start == Start::Point && !(_s.place > _s.left && _s.place < _s.right)) throw std::invalid_argument("The beads have to start between both ends.");
    if (_s.motion != Motion::White && _s.drive.kind != Drive::None) throw std::invalid_argument("A drive from outside needs white noise.");
    if (!_s.profile.empty() && (_s.motion != Motion::White || _s.drive.kind != Drive::None || _s.left_end == End::Open || _s.right_end == End::Open))
      throw std::invalid_argument("Noise that depends on the place needs white noise, two ends, and nothing that drives it.");
    _random.start(_s.seed);
    prepare(true);
    const double wide = _s.hi - _s.lo;
    if (_s.motion == Motion::White)
    {
      // Far away, cells can be as long as D / force
      auto longest = [&](double x) { const double f = std::fabs(_table(x));  return f > 1e-9 ? _s.D / f : 1e9; };
      _edges = make_edges(_s.left, _s.right, _s.cells, _s.left_end == End::Open, _s.right_end == End::Open, longest(_s.left), longest(_s.right));
    }
    else
    {
      const double a = _s.left_end == End::Open ? _s.left - wide : _s.left, b = _s.right_end == End::Open ? _s.right + wide : _s.right;
      _edges = make_edges(a, b, static_cast<int>(std::lround(0.6 * _s.cells * (b - a) / (_s.right - _s.left))), false, false, 0.0, 0.0);
    }
    const Drive& d = _s.drive;
    _centre = _wanted = d.c0;
    begin_stage(0);
    _push = push_at(0.0);
    if (_s.start == Start::Equilibrium) _begin = equilibrium(_push);
    else if (_s.start == Start::Point) _begin = spread(_edges, _s.place, _s.width);
    else
    {
      if (_s.left_end == End::Open || _s.right_end == End::Open) throw std::invalid_argument("Beads can only be spread evenly between two ends.");
      _begin.resize(_edges.size() - 1);
      for (std::size_t i = 0; i < _begin.size(); i++) _begin[i] = (_edges[i + 1] - _edges[i]) / (_s.right - _s.left);
    }
    place_beads(true);
    if (_s.motion != Motion::White)
    {
      _sheet.make(_s.motion, _edges.front(), _edges.back(), static_cast<int>(_begin.size()), _s.left_end == End::Target, _s.right_end == End::Target, [this](double x) { return _table(x); }, _s.D, _s.memory, _s.every * _s.dt, fall(), _s.reset > 0.0);
      _sheet.start(_begin);
    }
  }

  void Line::change(const LineSetup& setup)
  {
    if (setup.beads != _s.beads || setup.motion != _s.motion || setup.left != _s.left || setup.right != _s.right || setup.profile != _s.profile || (setup.reset > 0.0) != (_s.reset > 0.0) || setup.drive.kind != _s.drive.kind)
      throw std::invalid_argument("This needs a new start.");
    _s = setup;
    prepare(false);
    if (_s.motion != Motion::White) _sheet.push([this](double x) { return _table(x); }, _s.every * _s.dt);
  }

  /** Everything that follows from the settings */
  void Line::prepare(bool fresh)
  {
    if (_s.landscape.size() < 8) throw std::invalid_argument("The landscape is missing.");
    for (double u : _s.landscape) if (!std::isfinite(u)) throw std::invalid_argument("The landscape is not finite everywhere.");
    if (!(_s.D > 0.0) || !(_s.dt > 0.0) || _s.every < 1) throw std::invalid_argument("Noise and time step have to be larger than zero.");
    _u = Spline(_s.u0, _s.u1, _s.landscape);
    const int n = static_cast<int>(_s.landscape.size()) - 1;
    const double h = (_s.u1 - _s.u0) / n;
    _bent = !_s.profile.empty();
    if (!_bent)
    {
      // The derivative of the spline, exactly
      _table = Table{_s.u0, 1.0 / h, n, Vec(4 * n)};
      for (int i = 0; i < n; i++)
      {
        const double x = _s.u0 + i * h, a = _u.slope(x), b = _u.slope(x + 0.5 * h), c = i + 1 < n ? _u.slope(x + h) : _u.slope(_s.u1);
        _table.p[4 * i] = -a;
        _table.p[4 * i + 1] = 3.0 * a - 4.0 * b + c;
        _table.p[4 * i + 2] = -2.0 * a + 4.0 * b - 2.0 * c;
        _table.p[4 * i + 3] = 0.0;
      }
      _l = _s.left;
      _r = _s.right;
    }
    else
    {
      if (_s.profile.size() != _s.landscape.size()) throw std::invalid_argument("The noise is not given at the same places as the landscape.");
      for (double d : _s.profile) if (!(d > 0.0)) throw std::invalid_argument("The noise has to be larger than zero everywhere.");
      _profile = Spline(_s.u0, _s.u1, _s.profile);
      // y(x) and the exponent of the equilibrium, both by Simpson's rule
      Vec way(n + 1, 0.0), phi(n + 1, 0.0);
      for (int i = 0; i < n; i++)
      {
        const double x = _s.u0 + i * h, m = x + 0.5 * h, e = x + h;
        way[i + 1] = way[i] + h / 6.0 * (1.0 / std::sqrt(_profile(x)) + 4.0 / std::sqrt(_profile(m)) + 1.0 / std::sqrt(_profile(e)));
        phi[i + 1] = phi[i] + h / 6.0 * (_u.slope(x) / _profile(x) + 4.0 * _u.slope(m) / _profile(m) + _u.slope(e) / _profile(e)) / _s.D;
      }
      for (int i = 0; i <= n; i++) phi[i] += (1.0 - _s.rule) * std::log(_s.profile[i]);
      _way = Spline(_s.u0, _s.u1, way);
      _phi = Spline(_s.u0, _s.u1, phi);
      Vec place(n + 1), drift(n + 1);
      double x = _s.u0;
      for (int i = 0; i <= n; i++)
      {
        const double y = way[n] * i / n;
        for (int k = 0; k < 30; k++) x = std::clamp(x - (_way(x) - y) / _way.slope(x), _s.u0, _s.u1);
        place[i] = x;
        drift[i] = (-_u.slope(x) + (_s.rule - 0.5) * _s.D * _profile.slope(x)) / std::sqrt(_profile(x));
      }
      _place = Spline(0.0, way[n], place);
      _table = make_table(0.0, way[n], drift);
      _l = _way(_s.left);
      _r = _way(_s.right);
    }
    _full = make_step(_s.dt);
    _stiffness = stiffness();
    _prepared = -1.0;
    if (fresh) return;
    _push = push_at(_in_stage);
  }

  Line::Step Line::make_step(double h) const
  {
    Step s{h, std::sqrt(2.0 * _s.D * h), 0.0, 0.0, 0.0, 0.0, 0.0};
    if (_s.motion == Motion::Coloured || _s.motion == Motion::Inertia)
    {
      const double t = _s.memory, u = h / t, e = std::exp(-u), q = _s.D / t;
      s.keep = e;
      s.shake = std::sqrt(-q * std::expm1(-2.0 * u));
      // Mean, variance and covariance of the integral of the noise over the step
      s.carry = -t * std::expm1(-u);
      const double both = q * t * std::expm1(-u) * std::expm1(-u);
      const double var = q * t * t * (u < 0.03 ? u * u * u * (2.0 / 3.0 - u * (0.5 - u * (7.0 / 30.0 - u / 12.0))) : 2.0 * u - 3.0 + 4.0 * e - e * e);
      s.shared = both / s.shake;
      s.own = std::sqrt(std::max(0.0, var - s.shared * s.shared));
    }
    return s;
  }

  // ------------------------------------------------------------------------------------------------------------ one bead

  /** A wall is a mirror: beyond it is the same landscape, seen from behind. */
  double Line::folded(double x, bool& turned) const
  {
    turned = false;
    for (int k = 0; k < 1000; k++)
    {
      if (x < _l && _s.left_end == End::Wall) x = 2.0 * _l - x;
      else if (x > _r && _s.right_end == End::Wall) x = 2.0 * _r - x;
      else break;
      turned = !turned;
    }
    return x;
  }

  double Line::folded_force(double x, const Push& p) const
  {
    if (x >= _l && x <= _r) return force(x, p);
    bool turned;
    const double y = folded(x, turned), f = force(y, p);
    return turned ? -f : f;
  }

  /** Downhill without noise: one step of Runge and Kutta */
  double Line::flow(double x, double t, const Push& p) const
  {
    const double a = folded_force(x, p), b = folded_force(x + 0.5 * t * a, p), c = folded_force(x + 0.5 * t * b, p), d = folded_force(x + t * c, p);
    return x + t * (a + 2.0 * b + 2.0 * c + d) / 6.0;
  }

  Line::Outcome Line::advance(int i, const Step& s, const Push& p)
  {
    const double x = _x[i], h = s.h;
    if (_s.motion == Motion::Inertia)
    {
      // BAOAB: half a kick, half a move, friction and noise, half a move, half a kick
      double v = _z[i], place = x;
      const double kick = 0.5 * h / _s.memory;
      v += kick * force(x, p);
      for (int half = 0; half < 2; half++)
      {
        double next = place + 0.5 * h * v;
        const bool left = next < _l, right = next > _r;
        if ((left && _s.left_end == End::Target) || (right && _s.right_end == End::Target)) return {true, right, 0.5 * (half + ((right ? _r : _l) - place) / (next - place))};
        if ((left && _s.left_end == End::Wall) || (right && _s.right_end == End::Wall))
        {
          bool turned;
          next = folded(next, turned);
          if (turned) v = -v;
        }
        place = next;
        if (half == 0) v = s.keep * v + s.shake * _random.normal();
      }
      _x[i] = place;
      _z[i] = v + kick * force(place, p);
      return {};
    }

    double g;
    if (_s.motion == Motion::White) g = s.noise * _random.normal();
    else if (_s.motion == Motion::Coloured)
    {
      const double a = _random.normal(), b = _random.normal();
      g = s.carry * _z[i] + s.shared * a + s.own * b;
      _z[i] = s.keep * _z[i] + s.shake * a;
    }
    else
    {
      g = 0.0;
      for (double rest = h;;)
      {
        const double t = 2.0 * _s.memory * _random.exponential();
        if (t >= rest)
        {
          g += _z[i] * rest;
          break;
        }
        g += _z[i] * t;
        _z[i] = -_z[i];
        rest -= t;
      }
    }
    return land(i, s, p, g);
  }

  /** The usual method far from both ends, for most of the steps. It does the same as advance() and land(). Returns how many steps are
      done, which can be less than n. */
  int Line::glide(int i, int from, int n)
  {
    const double h = _full.h, noise = _full.noise, more = std::sqrt(40.0 * _s.D * h);
    const double a = _s.left_end == End::Open ? -1e300 : _l + more, b = _s.right_end == End::Open ? 1e300 : _r - more;
    double x = _x[i];
    int k = from;
    for (; k < n && x > a && x < b; k++)
    {
      const double g = noise * _random.normal(), f = _table(x), next = x + h * f + g, y = x + 0.5 * h * (f + _table(next)) + g;
      if (!(next > a && next < b && y > a && y < b))
      {
        _x[i] = x;
        const Outcome out = land(i, _full, Push{}, g);
        if (out.gone)
        {
          arrive(i, k, out);
          return n;
        }
        return k + 1;
      }
      x = y;
    }
    _x[i] = x;
    return k;
  }

  void Line::arrive(int i, int k, const Outcome& out)
  {
    _arrivals.push_back(_time + (k + out.when) * _full.h);
    _arrivals.push_back(out.right ? 1.0 : 0.0);
    _x[i] = GONE;
    _alive--;
  }

  /** The rest of a step, with the noise g */
  Line::Outcome Line::land(int i, const Step& s, const Push& p, double g)
  {
    const double x = _x[i], h = s.h;
    double y;
    switch (_s.scheme)
    {
      case Scheme::Splitting: y = flow(flow(x, 0.5 * h, p) + g, 0.5 * h, p); break;
      case Scheme::Leimkuhler:
        if (_s.motion == Motion::White)
        {
          y = x + h * force(x, p) + 0.5 * (_z[i] * s.noise + g);
          _z[i] = g / s.noise;
          break;
        }
        [[fallthrough]];                                      // it is made for white noise
      case Scheme::Euler: y = x + h * force(x, p) + g; break;
      default:
      {
        const double f = force(x, p);
        y = x + 0.5 * h * (f + folded_force(x + h * f + g, p)) + g;
      }
    }

    const double Dh = _s.D * h;
    const bool between = _s.between && _s.motion == Motion::White;
    Outcome out;
    auto look = [&](double a, double b, bool right) {
      if (b > 0.0 && (!between || a * b > 40.0 * Dh || _random.uniform() >= touched(a, b, Dh))) return;
      const double when = _s.motion != Motion::White ? a / (a - b) : between ? moment(a, b, Dh, _random) : 0.5;
      if (!out.gone || when < out.when) out = {true, right, when};
    };
    if (_s.left_end == End::Target) look(x - _l, y - _l, false);
    if (_s.right_end == End::Target) look(_r - x, _r - y, true);
    if (out.gone) return out;
    if (y < _l || y > _r)
    {
      if (_s.motion == Motion::White)
      {
        bool turned;
        y = folded(y, turned);
        if (turned && _s.scheme == Scheme::Leimkuhler) _z[i] = -_z[i];
      }
      else                                                    // it is pressed against the wall until the noise changes
      {
        if (_s.left_end == End::Wall) y = std::max(y, _l);
        if (_s.right_end == End::Wall) y = std::min(y, _r);
      }
    }
    _x[i] = y;
    return out;
  }

  /** A step in which the bead can be sent back to its start, once or several times */
  Line::Outcome Line::move(int i, double h, const Push& p)
  {
    if (_s.reset <= 0.0) return advance(i, h == _full.h ? _full : make_step(h), p);
    double gone = 0.0;
    for (;;)
    {
      const double next = _random.exponential() / _s.reset, part = std::min(next, h - gone);
      Outcome out = advance(i, part == _full.h ? _full : make_step(part), p);
      if (out.gone)
      {
        out.when = (gone + out.when * part) / h;
        return out;
      }
      gone += part;
      if (next > part || gone >= h) return {};
      _x[i] = birth();
      if (_s.motion != Motion::White || _s.scheme == Scheme::Leimkuhler) _z[i] = first_memory();
    }
  }

  // --------------------------------------------------------------------------------------------------------- the beginning

  /** Where a bead starts */
  double Line::birth()
  {
    double x = _s.place;
    if (_s.start == Start::Point)
    {
      if (_s.width > 0.0) do x = _s.place + _s.width * _random.normal(); while (x <= _edges.front() || x >= _edges.back());
    }
    else x = sample(_begin, _s.start == Start::Equilibrium ? push_at(0.0) : Push{});
    return _bent ? _way(x) : x;
  }

  double Line::first_memory()
  {
    if (_s.motion == Motion::Telegraph) return (_random.uniform() < 0.5 ? -1.0 : 1.0) * std::sqrt(_s.D / _s.memory);
    if (_s.motion == Motion::White) return _random.normal();
    return std::sqrt(_s.D / _s.memory) * _random.normal();
  }

  /** A place from the equilibrium: first the cell, then the place in it */
  double Line::sample(const Vec& cells, const Push& p)
  {
    double u = _random.uniform();
    std::size_t i = 0;
    while (i + 1 < cells.size() && (u -= cells[i]) > 0.0) i++;
    const double a = _edges[i], b = _edges[i + 1];
    if (_s.start == Start::Even) return a + (b - a) * _random.uniform();
    auto phi = [&](double x) { return _bent ? _phi(x) : energy(x, p) / _s.D; };
    const double least = std::min({phi(a), phi(b), phi(0.5 * (a + b))}) - 0.05;
    for (int k = 0; k < 1000; k++)
    {
      const double x = a + (b - a) * _random.uniform();
      if (_random.uniform() < std::exp(least - phi(x))) return x;
    }
    return 0.5 * (a + b);
  }

  Vec Line::equilibrium(const Push& p) const
  {
    const int n = static_cast<int>(_edges.size()) - 1;
    auto phi = [&](double x) { return _bent ? _phi(x) : energy(x, p) / _s.D; };
    double least = 1e300, sum = 0.0;
    for (int i = 0; i < n; i++) least = std::min(least, phi(0.5 * (_edges[i] + _edges[i + 1])));
    Vec w(n);
    for (int i = 0; i < n; i++)
    {
      const double a = _edges[i], h = _edges[i + 1] - a;
      static const double x[3] = {0.1127016653792583, 0.5, 0.8872983346207417}, g[3] = {5.0 / 18.0, 8.0 / 18.0, 5.0 / 18.0};
      for (int k = 0; k < 3; k++) w[i] += g[k] * h * std::exp(least - phi(a + x[k] * h));
      sum += w[i];
    }
    if ((_s.left_end == End::Open && w.front() > 1e-9 * sum) || (_s.right_end == End::Open && w.back() > 1e-9 * sum)) throw std::invalid_argument("There is no equilibrium, because nothing holds the beads together.");
    for (double& x : w) x /= sum;
    return w;
  }

  void Line::place_beads(bool everything)
  {
    const int n = _s.beads;
    if (everything)
    {
      _x.assign(n, 0.0);
      _z.assign(n, 0.0);
      _from.assign(n, 0.0);
      _work.assign(n, 0.0);
      _energy.assign(n, 0.0);
    }
    for (int i = 0; i < n; i++)
    {
      _x[i] = birth();
      _z[i] = first_memory();
      _from[i] = _bent ? _place(_x[i]) : _x[i];
      _work[i] = 0.0;
      _energy[i] = _bent ? 0.0 : energy(_x[i], _push);
    }
    _alive = n;
    _cells.assign(_begin.size() + 2, 0.0);
    std::copy(_begin.begin(), _begin.end(), _cells.begin() + 1);
  }

  // ------------------------------------------------------------------------------------------------------------ protocols

  Line::Push Line::push_at(double t) const
  {
    const Drive& d = _s.drive;
    auto trap = [](double c, double k) { return Push{0.5 * k * c * c, -k * c, 0.5 * k}; };
    if (d.kind == Drive::Wave) return {0.0, -d.strength * std::cos(2.0 * M_PI * (_time + t - _in_stage) / d.period), 0.0};
    if (d.kind == Drive::Hand) return trap(_centre, d.k0);
    if (d.kind == Drive::Trap)
    {
      if (_stage == 1 || (_stage == 4 && !d.back)) return trap(d.c1, d.k1);
      if (_stage == 3 || _stage == 4) return trap(d.c0, d.k0);
      const bool there = _stage == 0;
      const double c0 = there ? d.c0 : d.c1, c1 = there ? d.c1 : d.c0, k0 = there ? d.k0 : d.k1, k1 = there ? d.k1 : d.k0, T = _stage_time;
      if (t <= 0.0) return trap(c0, k0);
      if (t >= T * (1.0 - 1e-12)) return trap(c1, k1);
      return trap(c0 + (c1 - c0) * (d.best ? (1.0 + d.k0 * t) / (2.0 + d.k0 * T) : t / T), k0 + (k1 - k0) * t / T);
    }
    if (d.kind == Drive::Bit)
    {
      const double s = _stage == 0 ? std::clamp(t / _stage_time, 0.0, 1.0) : 1.0;
      const double b = s < 0.25 ? 1.0 - 4.0 * s : s < 0.5 ? 0.0 : s < 0.75 ? 4.0 * s - 2.0 : 1.0, f = s < 0.25 ? 0.0 : s < 0.5 ? 4.0 * s - 1.0 : s < 0.75 ? 1.0 : 4.0 - 4.0 * s;
      return {d.barrier * b * b, -d.force * f, -2.0 * d.barrier * b};
    }
    return {};
  }

  void Line::begin_stage(int stage)
  {
    const Drive& d = _s.drive;
    const double tick = _s.every * _s.dt;
    _stage = stage;
    _in_stage = 0.0;
    _stage_time = tick * std::max(1L, std::lround((stage % 2 ? d.rest : d.duration) / tick));
  }

  void Line::next_stage()
  {
    const Drive& d = _s.drive;
    if (_stage == 0 || _stage == 2) _runs.push_back({_stage == 2, _stage_time, work()});
    int next = _stage + 1;
    if (_stage == 1 && !d.back) next = 4;
    if (next == 4 && d.again) next = 0;
    begin_stage(next);
    if (next == 0 && !d.back)                                 // new beads for the next run
    {
      _push = push_at(0.0);
      place_beads(false);
    }
    else if (next == 0 || next == 2)
      for (int i = 0; i < _s.beads; i++)
      {
        _work[i] = 0.0;
        _energy[i] = energy(_x[i], _push);
      }
  }

  // ------------------------------------------------------------------------------------------------------------ all beads

  void Line::prepare_cells(const Push& p, double t)
  {
    const Function phi = _bent ? Function([this](double x) { return _phi(x); }) : Function([this, p](double x) { return energy(x, p) / _s.D; });
    const Function diffusion = _bent ? Function([this](double x) { return _s.D * _profile(x); }) : Function([this](double) { return _s.D; });
    Chain chain = make_chain(_edges, phi, diffusion, _s.left_end == End::Target, _s.right_end == End::Target);
    chain.lost = _s.reset;
    _propagator.prepare(chain, t);
    if (_s.reset <= 0.0) return;
    _again.assign(_begin.size() + 2, 0.0);
    std::copy(_begin.begin(), _begin.end(), _again.begin() + 1);
    _propagator.gather(_again.data());
    _again_all = std::accumulate(_again.begin(), _again.end(), 0.0);
  }

  void Line::tick()
  {
    const Drive& d = _s.drive;
    const bool driven = d.kind != Drive::None, staged = d.kind == Drive::Trap || d.kind == Drive::Bit;
    const double usual = _s.every * _s.dt, length = _s.grows ? std::max(usual, 0.02 * _time) : usual;
    const int n = _s.grows && length > usual ? 1 : _s.every;
    const double h = length / n;
    if (h != _full.h) _full = make_step(h);

    // What pushes in the middle of each step, and at the end of the tick
    std::vector<Push> pushes(n, _push);
    Push last = _push, middle = _push;
    if (driven)
    {
      const double from = _centre;
      const double way = std::clamp(_wanted - _centre, -20.0 * length, 20.0 * length);
      for (int k = 0; k < n; k++)
      {
        if (d.kind == Drive::Hand) _centre = from + way * (k + 0.5) / n;
        pushes[k] = push_at(_in_stage + (k + 0.5) * h);
      }
      if (d.kind == Drive::Hand) _centre = from + 0.5 * way;
      middle = push_at(_in_stage + 0.5 * length);
      if (d.kind == Drive::Hand) _centre = from + way;
      last = push_at(_in_stage + length);
    }

    const bool plain = !driven && _s.reset <= 0.0 && _s.motion == Motion::White && _s.scheme == Scheme::Heun;
    for (int i = 0; i < _s.beads; i++)
    {
      if (std::isnan(_x[i])) continue;
      if (plain)
      {
        for (int k = 0; k < n;)
        {
          k = glide(i, k, n);
          if (k >= n) break;
          const Outcome out = advance(i, _full, _push);       // near one of the ends
          if (out.gone)
          {
            arrive(i, k, out);
            break;
          }
          k++;
        }
        continue;
      }
      Push now = _push;
      double work = 0.0;
      auto change = [&](const Push& next) {
        const double x = _x[i];
        work += next.a0 - now.a0 + x * (next.a1 - now.a1 + x * (next.a2 - now.a2));
        now = next;
      };
      for (int k = 0; k < n; k++)
      {
        if (driven) change(pushes[k]);
        const Outcome out = move(i, h, pushes[k]);
        if (!out.gone) continue;
        arrive(i, k, out);
        break;
      }
      if (driven && !std::isnan(_x[i])) change(last);
      _work[i] += work;
    }

    if (_s.motion == Motion::White)
    {
      if (driven || _prepared != length)
      {
        prepare_cells(middle, length);
        _prepared = driven ? -1.0 : length;
      }
      const double all = std::accumulate(_cells.begin(), _cells.end(), 0.0);
      _propagator.apply(_cells.data());
      if (_s.reset > 0.0)
      {
        // What has been lost on the way began again, and has moved on since then
        const double lost = (all - std::accumulate(_cells.begin(), _cells.end(), 0.0)) / _again_all;
        for (std::size_t i = 0; i < _cells.size(); i++) _cells[i] += lost * _again[i];
      }
    }
    else
    {
      _sheet.step(_s.reset, _begin);
      _sheet.marginal(_cells);
    }

    _push = last;
    _time += length;
    _steps += n;
    if (staged && _stage < 4)
    {
      _in_stage += length;
      if (_in_stage > _stage_time * (1.0 - 1e-9)) next_stage();
    }
  }

  bool Line::sane() const
  {
    for (int i = 0; i < _s.beads; i += 1 + _s.beads / 500) if (std::isinf(_x[i])) return false;
    return std::isfinite(_cells[_cells.size() / 2]);
  }

  // ----------------------------------------------------------------------------------------------------- what there is to see

  void Line::positions(std::vector<float>& out) const
  {
    out.resize(_x.size());
    for (std::size_t i = 0; i < _x.size(); i++) out[i] = static_cast<float>(_bent && !std::isnan(_x[i]) ? _place(_x[i]) : _x[i]);
  }

  void Line::density(std::vector<float>& out) const { out.assign(_cells.begin(), _cells.end()); }

  std::map<std::string, double> Line::numbers() const
  {
    double sum = 0.0, squares = 0.0, away = 0.0, work = 0.0, gained = 0.0, speed = 0.0;
    for (int i = 0; i < _s.beads; i++)
    {
      work += _work[i];
      if (std::isnan(_x[i])) continue;
      const double x = _bent ? _place(_x[i]) : _x[i];
      sum += x;
      squares += x * x;
      away += (x - _from[i]) * (x - _from[i]);
      if (!_bent) gained += energy(x, _push) - _energy[i];
      speed += _z[i] * _z[i];
    }
    const double n = std::max(1, _alive), mean = sum / n;
    std::map<std::string, double> out{{"alive", _alive}, {"mean", mean}, {"spread", std::sqrt(std::max(0.0, squares / n - mean * mean))}, {"away", away / n}, {"stiffness", _stiffness}};
    // The same from the Fokker-Planck equation
    double all = 0.0, first = 0.0, second = 0.0;
    for (std::size_t i = 0; i + 1 < _edges.size(); i++)
    {
      const double x = 0.5 * (_edges[i] + _edges[i + 1]), p = _cells[i + 1];
      all += p;
      first += p * x;
      second += p * x * x;
    }
    out["cells_mean"] = first / all;
    out["cells_spread"] = std::sqrt(std::max(0.0, second / all - first * first / (all * all)));
    out["left"] = _cells.front();
    out["right"] = _cells.back();
    if (_s.motion == Motion::Inertia) out["speed"] = std::sqrt(speed / n);
    if (_s.drive.kind != Drive::None)
    {
      out["work"] = work / _s.beads;
      out["gained"] = gained / n;
      out["push"] = _push.a1;
      out["a0"] = _push.a0;
      out["a2"] = _push.a2;
      out["stage"] = _stage;
      out["done"] = _stage_time > 0.0 ? _in_stage / _stage_time : 0.0;
    }
    return out;
  }

  Arrival Line::theory() const
  {
    if (_s.motion != Motion::White || _s.drive.kind != Drive::None || (_s.left_end != End::Target && _s.right_end != End::Target)) return {-1.0, -1.0};
    const Function phi = _bent ? Function([this](double x) { return _phi(x); }) : Function([this](double x) { return _u(x) / _s.D; });
    const Function diffusion = _bent ? Function([this](double x) { return _s.D * _profile(x); }) : Function([this](double) { return _s.D; });
    Vec p(_begin.size() + 2, 0.0);
    std::copy(_begin.begin(), _begin.end(), p.begin() + 1);
    Arrival a = arrival(make_chain(_edges, phi, diffusion, _s.left_end == End::Target, _s.right_end == End::Target), p, _s.reset);
    // With an open end, there is a mean time only if something drives the beads back from there, or if they start again.
    if (_s.reset <= 0.0 && ((_s.left_end == End::Open && _table(-1e9) <= 1e-9) || (_s.right_end == End::Open && _table(1e9) >= -1e-9))) a.time = -1.0;
    return a;
  }

  double Line::fall() const
  {
    // From the highest place where beads start to the lowest one
    double top = -1e300, least = 1e300;
    for (std::size_t i = 0; i < _begin.size(); i++)
    {
      const double u = _u(0.5 * (_edges[i] + _edges[i + 1]));
      least = std::min(least, u);
      if (_begin[i] > 1e-7) top = std::max(top, u);
    }
    return top - least;
  }

  double Line::stiffness() const
  {
    // The largest change of the force over the step of a bead, where beads can be found: up to 12 kT above the lowest place
    double least = 1e300, most = 0.0;
    const double a = std::max(_s.left, _s.u0), b = std::min(_s.right, _s.u1);
    for (int i = 0; i <= 400; i++) least = std::min(least, _u(a + (b - a) * i / 400.0));
    for (int i = 0; i < 400; i++)
    {
      const double x = a + (b - a) * i / 400.0, y = a + (b - a) * (i + 1) / 400.0;
      if (_u(x) - least < 12.0 * _s.D) most = std::max(most, std::fabs(_u.slope(y) - _u.slope(x)) / (y - x));
    }
    const Drive& d = _s.drive;
    if (d.kind == Drive::Trap || d.kind == Drive::Hand) most += std::max(d.k0, d.kind == Drive::Trap ? d.k1 : 0.0);
    return most * _s.dt;
  }
}
