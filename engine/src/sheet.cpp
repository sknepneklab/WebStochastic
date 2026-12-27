/* This file is part of WebStochastic.

   A step has two parts. In one, only q changes. Its cells are made so that the mean of q decays exactly as it should, and so that the
   equilibrium is a normal distribution. In the other, everything moves along x with the speed that belongs to q. This is done by
   looking back to where it comes from, in the sum of all that is to the left, with polynomials of fifth degree. Nothing gets lost.
   With inertia, the force pushes everything along q. This is done in the same way, before and after the change of q. */

#include "sheet.hpp"

#include <numeric>

namespace webstochastic
{
  Chain Sheet::turning() const
  {
    // Rate from one cell to the next one, which is nearer to the middle by h if v > 0
    const double h = _hq, s2 = _sigma * _sigma;
    auto rate = [&](double v) {
      double sum = 0.0;
      const double u = std::fabs(v);
      for (int k = v >= 0.0 ? 0 : 1; k < 400; k++)
      {
        const double a = k * h * (2.0 * u + k * h) / (2.0 * s2);
        if (a > 45.0) break;
        sum += (u + k * h) * std::exp(-a);
      }
      return _rate * sum / h;
    };
    Chain chain{Vec(_m - 1), Vec(_m - 1)};
    for (int j = 0; j + 1 < _m; j++)
    {
      chain.up[j] = rate(-_q[j]);
      chain.down[j] = rate(_q[j + 1]);
    }
    return chain;
  }

  void Sheet::make(Motion motion, double left, double right, int n, bool left_target, bool right_target, const Function& force, double D, double memory, double dt, double fall, bool again)
  {
    _motion = motion;
    _again = again;
    _left = left;
    _n = n;
    _h = (right - left) / n;
    _dt = dt;
    _left_target = left_target;
    _right_target = right_target;
    _rate = 1.0 / memory;
    _sigma = std::sqrt(D / memory);                           // of the noise, and just as well of the velocity
    if (motion == Motion::Telegraph)
    {
      _m = 2;
      _q = {-_sigma, _sigma};
    }
    else
    {
      const double most = _sigma * (motion == Motion::Inertia ? std::sqrt(30.0 + 2.0 * std::max(0.0, fall) / D) : 5.5);
      _m = std::clamp(static_cast<int>(std::ceil(2.0 * most / (0.18 * _sigma))), 62, 200);
      _hq = 2.0 * most / _m;
      _q.resize(_m);
      for (int j = 0; j < _m; j++) _q[j] = -most + (j + 0.5) * _hq;
    }
    _p.assign(_n * _m, 0.0);
    _sum.resize(std::max(_n, _m) + 1);
    _column.resize(_m);
    prepare(force);
  }

  void Sheet::push(const Function& force, double dt)
  {
    _dt = dt;
    prepare(force);
  }

  Sheet::From Sheet::look_at(double s, int n)
  {
    From f;
    s = std::clamp(s, 0.0, static_cast<double>(n));
    f.i = std::min(static_cast<int>(s), n - 1);
    f.k = std::clamp(f.i - 2, 0, n - 5);
    const double u = s - f.k;
    for (int a = 0; a < 6; a++)
    {
      f.w[a] = 1.0;
      for (int b = 0; b < 6; b++) if (b != a) f.w[a] *= (u - b) / (a - b);
    }
    return f;
  }

  double Sheet::looked(const From& f, const double* sums)
  {
    const double *s = sums + f.k, *w = f.w, a = sums[f.i], b = sums[f.i + 1];
    return std::clamp(w[0] * s[0] + w[1] * s[1] + w[2] * s[2] + w[3] * s[3] + w[4] * s[4] + w[5] * s[5], std::min(a, b), std::max(a, b));
  }

  void Sheet::prepare(const Function& force)
  {
    // Short steps where the noise changes quickly. With only two speeds, all that turns in one step moves on together.
    const double longest = _motion == Motion::Telegraph ? std::min(0.1 / _rate, 0.4 * _h / _sigma) : 0.1 / _rate;
    _parts = std::clamp(static_cast<int>(std::ceil(_dt / longest)), 1, 200);
    if (_again) _parts += _parts % 2;
    const double dt = _dt / _parts;
    if (_motion != Motion::Telegraph)
    {
      const Chain chain = turning();
      _turn.prepare(chain, dt);
      _half.prepare(chain, 0.5 * dt);
    }
    if (_motion == Motion::Inertia)
    {
      _kick.resize(_n * (_m + 1));
      _half_kick.resize(_n * (_m + 1));
      for (int i = 0; i < _n; i++)
      {
        const double shift = 0.5 * dt * _rate * force(_left + (i + 0.5) * _h) / _hq;
        for (int j = 0; j <= _m; j++)
        {
          _kick[i * (_m + 1) + j] = look_at(j - shift, _m);
          _half_kick[i * (_m + 1) + j] = look_at(j - 0.5 * shift, _m);
        }
      }
    }
    _from.resize(_m * (_n + 1));
    for (int j = 0; j < _m; j++)
      for (int i = 0; i <= _n; i++)
      {
        double x = _left + i * _h;
        if (_motion == Motion::Inertia) x -= _q[j] * dt;
        else
        {
          const int parts = 2;
          const double e = -dt / parts;
          auto u = [&](double y) { return force(y) + _q[j]; };
          for (int s = 0; s < parts; s++)
          {
            const double a = u(x), b = u(x + 0.5 * e * a), c = u(x + 0.5 * e * b), d = u(x + e * c);
            x += e * (a + 2.0 * b + 2.0 * c + d) / 6.0;
          }
        }
        _from[j * (_n + 1) + i] = look_at((x - _left) / _h, _n);
      }
  }

  Vec Sheet::weights() const
  {
    Vec w(_m, 1.0);
    if (_motion != Motion::Telegraph) for (int j = 0; j < _m; j++) w[j] = std::exp(-0.5 * _q[j] * _q[j] / (_sigma * _sigma));
    const double sum = std::accumulate(w.begin(), w.end(), 0.0);
    for (double& x : w) x /= sum;
    return w;
  }

  void Sheet::start(const Vec& cells)
  {
    const Vec w = weights();
    for (int j = 0; j < _m; j++) for (int i = 0; i < _n; i++) _p[j * _n + i] = w[j] * cells[i];
    _gone_left = _gone_right = 0.0;
    _first = true;
  }

  void Sheet::reset(double part, const Vec& cells)
  {
    const double sum = std::accumulate(_p.begin(), _p.end(), 0.0);
    const Vec w = weights();
    for (int j = 0; j < _m; j++) for (int i = 0; i < _n; i++) _p[j * _n + i] += part * (sum * w[j] * cells[i] - _p[j * _n + i]);
  }

  void Sheet::kick(const std::vector<From>& from)
  {
    for (int i = 0; i < _n; i++)
    {
      _sum[0] = 0.0;
      for (int j = 0; j < _m; j++) _sum[j + 1] = _sum[j] + _p[j * _n + i];
      const From* f = &from[i * (_m + 1)];
      double before = 0.0;
      for (int j = 0; j < _m; j++)
      {
        const double next = j + 1 < _m ? looked(f[j + 1], _sum.data()) : _sum[_m];
        _p[j * _n + i] = next - before;
        before = next;
      }
    }
  }

  void Sheet::turn(bool half)
  {
    if (_motion == Motion::Telegraph)
    {
      const double stay = 0.5 * (1.0 + std::exp(-_rate * _dt / _parts * (half ? 0.5 : 1.0)));
      for (int i = 0; i < _n; i++)
      {
        const double a = _p[i], b = _p[_n + i];
        _p[i] = stay * a + (1.0 - stay) * b;
        _p[_n + i] = stay * b + (1.0 - stay) * a;
      }
      return;
    }
    const bool pushed = _motion == Motion::Inertia;
    if (pushed) kick(half ? _half_kick : _kick);
    Propagator& all = half ? _half : _turn;
    for (int i = 0; i < _n; i++)
    {
      for (int j = 0; j < _m; j++) _column[j] = _p[j * _n + i];
      all.apply(_column.data());
      for (int j = 0; j < _m; j++) _p[j * _n + i] = _column[j];
    }
    if (pushed) kick(half ? _half_kick : _kick);
  }

  void Sheet::move()
  {
    for (int j = 0; j < _m; j++)
    {
      double* p = &_p[j * _n];
      _sum[0] = 0.0;
      for (int i = 0; i < _n; i++) _sum[i + 1] = _sum[i] + p[i];
      const From* f = &_from[j * (_n + 1)];
      const double total = _sum[_n], first = looked(f[0], _sum.data()), last = looked(f[_n], _sum.data());
      if (_left_target) _gone_left += first;
      if (_right_target) _gone_right += total - last;
      double before = _left_target ? first : 0.0;
      for (int i = 0; i < _n; i++)
      {
        const double next = i + 1 < _n ? looked(f[i + 1], _sum.data()) : _right_target ? last : total;
        p[i] = next - before;
        before = next;
      }
    }
  }

  void Sheet::step(double reset_rate, const Vec& begin)
  {
    // The place does not change while q turns. So half of a turn before and after each move is the same as a whole one in between.
    for (int k = 0; k < _parts; k++)
    {
      // In the middle of each pair of parts. So the last ones that began again have already moved on when someone looks.
      if (reset_rate > 0.0 && k % 2 == 1) reset(-std::expm1(-2.0 * reset_rate * _dt / _parts), begin);
      turn(_first);
      _first = false;
      move();
    }
  }

  void Sheet::marginal(Vec& out) const
  {
    out.assign(_n + 2, 0.0);
    out[0] = _gone_left;
    out[_n + 1] = _gone_right;
    for (int j = 0; j < _m; j++) for (int i = 0; i < _n; i++) out[i + 1] += _p[j * _n + i];
  }
}
