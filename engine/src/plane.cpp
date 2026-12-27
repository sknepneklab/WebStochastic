/* This file is part of WebStochastic. */

#include "plane.hpp"

#include <numeric>

namespace webstochastic
{
  Plane::Plane(const PlaneSetup& setup) : _s(setup), _alive(setup.beads)
  {
    if (_s.beads < 1 || _s.beads > 200000) throw std::invalid_argument("There can be between 1 and 200000 beads.");
    if (std::fabs(_s.x) >= _s.half || std::fabs(_s.y) >= _s.half) throw std::invalid_argument("The beads have to start between the walls.");
    if (_s.target && !_s.even && std::hypot(_s.x - _s.tx, _s.y - _s.ty) <= _s.radius) throw std::invalid_argument("The beads have to start outside of the target.");
    _random.start(_s.seed);
    prepare();
    const int n = _s.cells;
    auto inside = [&](double x, double y) { return _s.target && std::hypot(x - _s.tx, y - _s.ty) <= _s.radius; };
    _x.resize(2 * _s.beads);
    for (int i = 0; i < _s.beads; i++)
      do
      {
        _x[2 * i] = _s.even ? _s.half * (2.0 * _random.uniform() - 1.0) : _s.x + _s.width * _random.normal();
        _x[2 * i + 1] = _s.even ? _s.half * (2.0 * _random.uniform() - 1.0) : _s.y + _s.width * _random.normal();
      } while (std::fabs(_x[2 * i]) >= _s.half || std::fabs(_x[2 * i + 1]) >= _s.half || inside(_x[2 * i], _x[2 * i + 1]));
    _from = _x;
    _p.assign(n * n, 0.0);
    _q.resize(n * n);
    if (_s.even) for (int k = 0; k < n * n; k++) _p[k] = inside(centre(k % n), centre(k / n)) ? 0.0 : 1.0;
    else
    {
      const Vec edges = make_edges(-_s.half, _s.half, n, false, false, 0.0, 0.0), a = spread(edges, _s.x, _s.width), b = spread(edges, _s.y, _s.width);
      for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) _p[j * n + i] = a[i] * b[j];
      for (int k : _inside) _p[k] = 0.0;
    }
    const double sum = std::accumulate(_p.begin(), _p.end(), 0.0);
    for (double& p : _p) p /= sum;
  }

  void Plane::change(const PlaneSetup& setup)
  {
    if (setup.beads != _s.beads || setup.half != _s.half || setup.target != _s.target || setup.cells != _s.cells) throw std::invalid_argument("This needs a new start.");
    _s = setup;
    prepare();
  }

  void Plane::prepare()
  {
    const int n = _s.cells, m = _s.points;
    if (static_cast<int>(_s.landscape.size()) != (m + 1) * (m + 1) || m < 8) throw std::invalid_argument("The landscape is missing.");
    for (double u : _s.landscape) if (!std::isfinite(u)) throw std::invalid_argument("The landscape is not finite everywhere.");
    if (!(_s.Dx > 0.0) || !(_s.Dy > 0.0) || !(_s.dt > 0.0)) throw std::invalid_argument("Noise and time step have to be larger than zero.");
    _u = Spline2(-_s.u, _s.u, _s.landscape, m);
    _rows.resize(n);
    _columns.resize(n);
    _along.resize(n);
    _across.resize(n);
    const double t = _s.every * _s.dt;
    for (int k = 0; k < n; k++)
    {
      _rows[k] = line(k, true);
      _columns[k] = line(k, false);
      _along[k].prepare(_rows[k], 0.5 * t);
      _across[k].prepare(_columns[k], t);
    }
    _inside.clear();
    if (_s.target) for (int k = 0; k < n * n; k++) if (std::hypot(centre(k % n) - _s.tx, centre(k / n) - _s.ty) <= _s.radius) _inside.push_back(k);
  }

  /** The cells of a row or column as a chain. Cells in the target keep what comes in. */
  Chain Plane::line(int k, bool row) const
  {
    static const double g[3] = {0.1127016653792583, 0.5, 0.8872983346207417}, w[3] = {5.0 / 18.0, 8.0 / 18.0, 5.0 / 18.0};
    const int n = _s.cells;
    const double h = 2.0 * _s.half / n, D = row ? _s.Dx : _s.Dy, side = centre(k);
    auto phi = [&](double x) { return (row ? _u(x, side) : _u(side, x)) / D; };
    // Where the target begins and ends on this line
    const double from = row ? _s.tx : _s.ty, off = side - (row ? _s.ty : _s.tx), reach2 = _s.target ? _s.radius * _s.radius - off * off : -1.0, reach = reach2 > 0.0 ? std::sqrt(reach2) : -1.0;
    auto in = [&](double x) { return reach > 0.0 && std::fabs(x - from) <= reach; };
    Chain chain{Vec(n - 1), Vec(n - 1)};
    double a = centre(0), fa = phi(a);
    for (int i = 0; i + 1 < n; i++)
    {
      const double b = centre(i + 1), fb = phi(b);
      const bool ia = in(a), ib = in(b);
      double x0 = a, x1 = b;                                  // only as far as the edge of the target
      if (ib && !ia) x1 = std::max(from - reach, a + 0.05 * h);
      if (ia && !ib) x0 = std::min(from + reach, b - 0.05 * h);
      double r = 0.0;
      for (int q = 0; q < 3; q++) r += w[q] * (x1 - x0) * std::exp(phi(x0 + g[q] * (x1 - x0)) - fa) / D;
      chain.up[i] = ia ? 0.0 : 1.0 / (h * r);
      chain.down[i] = ib ? 0.0 : std::exp(fb - fa) / (h * r);
      a = b;
      fa = fb;
    }
    return chain;
  }

  void Plane::turn()
  {
    const int n = _s.cells, B = 16;
    for (int j0 = 0; j0 < n; j0 += B) for (int i0 = 0; i0 < n; i0 += B)
      for (int j = j0; j < std::min(n, j0 + B); j++) for (int i = i0; i < std::min(n, i0 + B); i++) _q[i * n + j] = _p[j * n + i];
    _p.swap(_q);
  }

  void Plane::tick()
  {
    const int n = _s.cells;
    const double h = _s.dt, sx = std::sqrt(2.0 * _s.Dx * h), sy = std::sqrt(2.0 * _s.Dy * h), L = _s.half;
    // A wall is a mirror, for the place and for the force
    auto force = [&](double x, double y, double& fx, double& fy) {
      double a = 1.0, b = 1.0;
      if (x > L) { x = 2.0 * L - x;  a = -1.0; }
      else if (x < -L) { x = -2.0 * L - x;  a = -1.0; }
      if (y > L) { y = 2.0 * L - y;  b = -1.0; }
      else if (y < -L) { y = -2.0 * L - y;  b = -1.0; }
      _u(x, y, fx, fy);
      fx *= -a;
      fy *= -b;
    };
    for (int i = 0; i < _s.beads; i++)
    {
      double &X = _x[2 * i], &Y = _x[2 * i + 1];
      if (std::isnan(X)) continue;
      for (int k = 0; k < _s.every; k++)
      {
        const double gx = sx * _random.normal(), gy = sy * _random.normal();
        double fx, fy, ex, ey;
        force(X, Y, fx, fy);
        force(X + h * fx + gx, Y + h * fy + gy, ex, ey);
        double x = X + 0.5 * h * (fx + ex) + gx, y = Y + 0.5 * h * (fy + ey) + gy;
        if (_s.target)
        {
          const double r = std::hypot(X - _s.tx, Y - _s.ty), dx = x - _s.tx, dy = y - _s.ty, q = std::hypot(dx, dy);
          const double Dh = h * (_s.Dx * dx * dx + _s.Dy * dy * dy) / (q * q), a = r - _s.radius, b = q - _s.radius;
          if (b <= 0.0 || (_s.between && a * b < 40.0 * Dh && _random.uniform() < touched(a, b, Dh)))
          {
            _arrivals.push_back(_time + h * (k + (_s.between ? moment(a, b, Dh, _random) : 0.5)));
            _arrivals.push_back(0.0);
            X = Y = GONE;
            _alive--;
            break;
          }
        }
        if (x > L) x = 2.0 * L - x;
        else if (x < -L) x = -2.0 * L - x;
        if (y > L) y = 2.0 * L - y;
        else if (y < -L) y = -2.0 * L - y;
        X = x;
        Y = y;
      }
    }
    for (int k = 0; k < n; k++) _along[k].apply(&_p[k * n]);
    turn();
    for (int k = 0; k < n; k++) _across[k].apply(&_p[k * n]);
    turn();
    for (int k = 0; k < n; k++) _along[k].apply(&_p[k * n]);
    for (int k : _inside)
    {
      _arrived += _p[k];
      _p[k] = 0.0;
    }
    _time += _s.every * h;
    _steps += _s.every;
  }

  bool Plane::sane() const
  {
    for (int i = 0; i < 2 * _s.beads; i += 1 + _s.beads / 500) if (std::isinf(_x[i])) return false;
    return std::isfinite(_p[_p.size() / 2]);
  }

  std::map<std::string, double> Plane::numbers() const
  {
    double mx = 0.0, my = 0.0, xx = 0.0, yy = 0.0, xy = 0.0, away = 0.0, turning = 0.0;
    for (int i = 0; i < _s.beads; i++)
    {
      const double x = _x[2 * i], y = _x[2 * i + 1];
      if (std::isnan(x)) continue;
      double gx, gy;
      _u(x, y, gx, gy);
      mx += x;
      my += y;
      xx += x * x;
      yy += y * y;
      xy += x * y;
      turning += y * gx - x * gy;
      away += (x - _from[2 * i]) * (x - _from[2 * i]) + (y - _from[2 * i + 1]) * (y - _from[2 * i + 1]);
    }
    const double n = std::max(1, _alive);
    // The same torque from the Fokker-Planck equation
    double torque = 0.0, all = 0.0;
    for (int k = 0; k < _s.cells * _s.cells; k++)
    {
      double gx, gy;
      const double x = centre(k % _s.cells), y = centre(k / _s.cells);
      _u(x, y, gx, gy);
      torque += _p[k] * (y * gx - x * gy);
      all += _p[k];
    }
    return {{"alive", _alive}, {"mean_x", mx / n}, {"mean_y", my / n}, {"xx", xx / n}, {"yy", yy / n}, {"xy", xy / n}, {"away", away / n}, {"turning", turning / n}, {"cells_turning", torque / all}, {"left", _arrived}, {"right", 0.0}};
  }

  std::vector<float> Plane::current(int block) const
  {
    const int n = _s.cells, m = n / block;
    const double h = 2.0 * _s.half / n;
    std::vector<float> out(2 * m * m, 0.0f);
    for (int j = 0; j < n; j++)
      for (int i = 0; i + 1 < n; i++)
      {
        const double x = (_rows[j].up[i] * _p[j * n + i] - _rows[j].down[i] * _p[j * n + i + 1]) / h, y = (_columns[j].up[i] * _p[i * n + j] - _columns[j].down[i] * _p[(i + 1) * n + j]) / h;
        out[2 * ((j / block) * m + i / block)] += static_cast<float>(x / (block * block));
        out[2 * ((i / block) * m + j / block) + 1] += static_cast<float>(y / (block * block));
      }
    return out;
  }
}
