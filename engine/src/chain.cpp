/* This file is part of WebStochastic. */

#include "chain.hpp"

namespace webstochastic
{
  namespace
  {
    /** Integral of f from a to b, with six points of Gauss */
    double integral(const Function& f, double a, double b)
    {
      static const double x[3] = {0.2386191860831969, 0.6612093864662645, 0.9324695142031521}, w[3] = {0.4679139345726910, 0.3607615730481386, 0.1713244923791704};
      const double m = 0.5 * (a + b), r = 0.5 * (b - a);
      double sum = 0.0;
      for (int k = 0; k < 3; k++) sum += w[k] * (f(m - r * x[k]) + f(m + r * x[k]));
      return r * sum;
    }

    /** (A - z) x = c p for a tridiagonal A, prepared once and used many times */
    template <class T>
    void factorise(const Chain& chain, double t, T z, std::vector<T>& low, std::vector<T>& m, std::vector<T>& g)
    {
      const int n = chain.size();
      low.resize(n);
      m.resize(n);
      g.resize(n);
      for (int i = 0; i < n; i++)
      {
        const double out = (i < n - 1 ? chain.up[i] : 0.0) + (i > 0 ? chain.down[i - 1] : 0.0), in = i > 0 ? chain.up[i - 1] : 0.0, lost = i > 0 && i < n - 1 ? chain.lost : 0.0;
        const T d = -t * (out + lost) - z - (i > 0 ? t * in * g[i - 1] : T(0));
        m[i] = T(1) / d;
        low[i] = t * in * m[i];
        g[i] = i < n - 1 ? t * chain.down[i] * m[i] : T(0);
      }
    }
  }

  Chain make_chain(const Vec& edges, const Function& phi, const Function& diffusion, bool left, bool right)
  {
    const int n = static_cast<int>(edges.size()) - 1;
    Chain chain{Vec(n + 1, 0.0), Vec(n + 1, 0.0), 0.0};
    Vec c(n), f(n), w(n);
    for (int i = 0; i < n; i++)
    {
      c[i] = 0.5 * (edges[i] + edges[i + 1]);
      f[i] = phi(c[i]);
      w[i] = integral([&](double x) { return std::exp(f[i] - phi(x)); }, edges[i], c[i]) + integral([&](double x) { return std::exp(f[i] - phi(x)); }, c[i], edges[i + 1]);
    }
    auto resistance = [&](double f0, double a, double b) { return integral([&](double x) { return std::exp(phi(x) - f0) / diffusion(x); }, a, b); };
    for (int i = 0; i + 1 < n; i++)
    {
      const double r = resistance(f[i], c[i], edges[i + 1]) + resistance(f[i], edges[i + 1], c[i + 1]);
      chain.up[i + 1] = 1.0 / (w[i] * r);
      chain.down[i + 1] = std::exp(f[i + 1] - f[i]) / (w[i + 1] * r);
    }
    if (left) chain.down[0] = 1.0 / (w[0] * resistance(f[0], edges[0], c[0]));
    if (right) chain.up[n] = 1.0 / (w[n - 1] * resistance(f[n - 1], c[n - 1], edges[n]));
    return chain;
  }

  void Propagator::prepare(const Chain& chain, double t)
  {
    // exp(z) = P(z) / Q(z) = c1 / (z - z1) + 2 Re c2 / (z - z2), with P = 1 + 2z/5 + z^2/20 and Q = 1 - 3z/5 + 3z^2/20 - z^3/60
    static const auto poles = [] {
      Complex z[2] = {{3.6378, 0.0}, {2.6811, 3.0504}}, c[2];
      for (int k = 0; k < 2; k++)
      {
        for (int i = 0; i < 20; i++) z[k] -= (1.0 - 0.6 * z[k] + 0.15 * z[k] * z[k] - z[k] * z[k] * z[k] / 60.0) / (-0.6 + 0.3 * z[k] - 0.05 * z[k] * z[k]);
        c[k] = (1.0 + 0.4 * z[k] + 0.05 * z[k] * z[k]) / (-0.6 + 0.3 * z[k] - 0.05 * z[k] * z[k]);
      }
      return std::vector<Complex>{z[0], c[0], z[1], c[1]};
    }();
    _n = chain.size();
    _c1 = poles[1].real();
    _c2 = 2.0 * poles[3];
    // (exp(z) - 1) / z has the same poles, with the numbers above divided by z1 and z2
    _d1 = (poles[1] / poles[0]).real();
    _d2 = 2.0 * poles[3] / poles[2];
    factorise<double>(chain, t, poles[0].real(), _low1, _m1, _g1);
    factorise<Complex>(chain, t, poles[2], _low2, _m2, _g2);
    _x.resize(_n);
    _y.resize(_n);
  }

  void Propagator::apply(double* p) { solve(p, _c1, _c2); }
  void Propagator::gather(double* p) { solve(p, _d1, _d2); }

  void Propagator::solve(double* p, double c1, Complex c2)
  {
    // Written out for the complex numbers, because std::complex checks for infinities
    double x = 0.0, re = 0.0, im = 0.0;
    const double cr = c2.real(), ci = c2.imag();
    for (int i = 0; i < _n; i++)
    {
      _x[i] = x = c1 * p[i] * _m1[i] - _low1[i] * x;
      const Complex m = _m2[i], l = _low2[i];
      const double a = p[i] * (cr * m.real() - ci * m.imag()) - (l.real() * re - l.imag() * im), b = p[i] * (cr * m.imag() + ci * m.real()) - (l.real() * im + l.imag() * re);
      _y[i] = Complex(re = a, im = b);
    }
    x = re = im = 0.0;
    for (int i = _n - 1; i >= 0; i--)
    {
      x = _x[i] - _g1[i] * x;
      const Complex g = _g2[i];
      const double a = _y[i].real() - (g.real() * re - g.imag() * im), b = _y[i].imag() - (g.real() * im + g.imag() * re);
      re = a;
      im = b;
      p[i] = x + re;
    }
  }

  Arrival arrival(const Chain& chain, const Vec& p, double reset)
  {
    // The equations backwards in time: one number for every cell where a walk can begin
    const int n = chain.size();
    auto solve = [&](double source, double left, double right, double rate) {
      Vec g(n, 0.0), y(n, 0.0), x(n, 0.0);
      x[0] = left;
      x[n - 1] = right;
      for (int i = 1; i < n - 1; i++)
      {
        const double up = chain.up[i], down = chain.down[i - 1], m = up + down + rate - down * g[i - 1];
        g[i] = up / m;
        y[i] = (source + down * (i > 1 ? y[i - 1] : left)) / m;
      }
      for (int i = n - 2; i >= 1; i--) x[i] = y[i] + g[i] * x[i + 1];
      double sum = 0.0;
      for (int i = 0; i < n; i++) sum += p[i] * x[i];
      return sum;
    };
    if (chain.down[0] == 0.0 && chain.up[n - 2] == 0.0) return {-1.0, 0.0};
    if (reset > 0.0)
    {
      const double both = solve(0.0, 1.0, 1.0, reset);
      return {(1.0 - both) / (reset * both), solve(0.0, 0.0, 1.0, reset) / both};
    }
    const double time = solve(1.0, 0.0, 0.0, 0.0);
    return {std::isfinite(time) ? time : -1.0, solve(0.0, 0.0, 1.0, 0.0)};
  }
}
