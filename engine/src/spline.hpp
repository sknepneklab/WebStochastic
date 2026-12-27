/* This file is part of WebStochastic. Smooth functions through values on an even grid: cubic splines in one and two dimensions.
   Outside of the grid they go on along straight lines. */

#pragma once

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <vector>

namespace webstochastic
{
  using Vec = std::vector<double>;

  /** Coefficients of the cubic B-spline through n values, with straight ends. Two more than there are values. */
  inline Vec spline_coefficients(const double* f, int n, int stride = 1)
  {
    Vec c(n + 2), u(n), d(n);
    // c[i] + 4 c[i+1] + c[i+2] = 6 f[i], and no curvature at the ends, so c[1] = f[0] and c[n] = f[n-1]
    auto at = [&](int i) { return f[static_cast<std::ptrdiff_t>(i) * stride]; };
    c[1] = at(0);
    c[n] = at(n - 1);
    for (int i = 1; i < n - 1; i++)
    {
      const double rhs = 6.0 * at(i) - (i == 1 ? c[1] : 0.0) - (i == n - 2 ? c[n] : 0.0), m = 4.0 - (i > 1 ? u[i - 1] : 0.0);
      u[i] = 1.0 / m;
      d[i] = (rhs - (i > 1 ? d[i - 1] : 0.0)) / m;
    }
    for (int i = n - 2; i >= 1; i--) c[i + 1] = d[i] - (i < n - 2 ? u[i] * c[i + 2] : 0.0);
    c[0] = 2.0 * c[1] - c[2];
    c[n + 1] = 2.0 * c[n] - c[n - 1];
    return c;
  }

  class Spline
  {
  public:
    Spline() = default;
    Spline(double x0, double x1, const Vec& f) : _x0(x0), _n(static_cast<int>(f.size()) - 1), _h((x1 - x0) / _n), _p(4 * _n)
    {
      const Vec c = spline_coefficients(f.data(), _n + 1);
      for (int i = 0; i < _n; i++)
      {
        const double a = c[i], b = c[i + 1], d = c[i + 2], e = c[i + 3];
        _p[4 * i] = (a + 4.0 * b + d) / 6.0;
        _p[4 * i + 1] = (d - a) / 2.0;
        _p[4 * i + 2] = (a - 2.0 * b + d) / 2.0;
        _p[4 * i + 3] = (e - a + 3.0 * (b - d)) / 6.0;
      }
    }

    double operator()(double x) const
    {
      const double s = (x - _x0) / _h, t = std::clamp(s, 0.0, static_cast<double>(_n));
      const int i = std::min(static_cast<int>(t), _n - 1);
      const double u = t - i, *p = &_p[4 * i], value = p[0] + u * (p[1] + u * (p[2] + u * p[3]));
      return s == t ? value : value + (s - t) * (p[1] + u * (2.0 * p[2] + 3.0 * u * p[3]));
    }

    double slope(double x) const
    {
      const double t = std::clamp((x - _x0) / _h, 0.0, static_cast<double>(_n));
      const int i = std::min(static_cast<int>(t), _n - 1);
      const double u = t - i, *p = &_p[4 * i];
      return (p[1] + u * (2.0 * p[2] + 3.0 * u * p[3])) / _h;
    }

  private:
    double _x0 = 0.0;
    int _n = 1;
    double _h = 1.0;
    Vec _p = Vec(4, 0.0);
  };

  /** A function of x and y on a square grid. f[j * (n + 1) + i] belongs to x0 + i h, y0 + j h. */
  class Spline2
  {
  public:
    Spline2() = default;
    Spline2(double x0, double x1, const Vec& f, int n) : _x0(x0), _n(n), _h((x1 - x0) / n), _w(n + 3), _c((n + 3) * (n + 3))
    {
      Vec half((n + 1) * (n + 3));
      for (int j = 0; j <= n; j++)
      {
        const Vec c = spline_coefficients(&f[j * (n + 1)], n + 1);
        std::copy(c.begin(), c.end(), half.begin() + j * _w);
      }
      for (int i = 0; i < _w; i++)
      {
        const Vec c = spline_coefficients(&half[i], n + 1, _w);
        for (int j = 0; j < _w; j++) _c[j * _w + i] = c[j];
      }
    }

    /** Value and both derivatives */
    double operator()(double x, double y, double& gx, double& gy) const
    {
      double bx[4], dx[4], by[4], dy[4];
      const int i = basis((x - _x0) / _h, bx, dx), j = basis((y - _x0) / _h, by, dy);
      double v = 0.0;
      gx = gy = 0.0;
      for (int l = 0; l < 4; l++)
      {
        const double* c = &_c[(j + l) * _w + i];
        const double a = c[0] * bx[0] + c[1] * bx[1] + c[2] * bx[2] + c[3] * bx[3], b = c[0] * dx[0] + c[1] * dx[1] + c[2] * dx[2] + c[3] * dx[3];
        v += by[l] * a;
        gx += by[l] * b;
        gy += dy[l] * a;
      }
      gx /= _h;
      gy /= _h;
      return v;
    }

    double operator()(double x, double y) const
    {
      double a, b;
      return (*this)(x, y, a, b);
    }

  private:
    double _x0 = 0.0;
    int _n = 1;
    double _h = 1.0;
    int _w = 4;
    Vec _c = Vec(16, 0.0);

    int basis(double s, double* b, double* d) const
    {
      s = std::clamp(s, 0.0, static_cast<double>(_n));
      const int i = std::min(static_cast<int>(s), _n - 1);
      const double u = s - i, w = 1.0 - u;
      b[0] = w * w * w / 6.0;
      b[1] = (4.0 + u * u * (3.0 * u - 6.0)) / 6.0;
      b[2] = (4.0 + w * w * (3.0 * w - 6.0)) / 6.0;
      b[3] = u * u * u / 6.0;
      d[0] = -0.5 * w * w;
      d[1] = 0.5 * u * (3.0 * u - 4.0);
      d[2] = 0.5 * w * (4.0 - 3.0 * w);
      d[3] = 0.5 * u * u;
      return i;
    }
  };
}
