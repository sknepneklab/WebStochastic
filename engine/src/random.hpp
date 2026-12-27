/* This file is part of WebStochastic. Random numbers: xoshiro256+ (Blackman and Vigna, ACM Trans. Math. Softw. 47, 36 (2021)),
   normal numbers with Marsaglia's polar method. They have the right tails, which matter for rare events. */

#pragma once

#include <cmath>
#include <cstdint>

namespace webstochastic
{
  class Random
  {
  public:
    explicit Random(std::uint64_t seed = 1) { start(seed); }

    void start(std::uint64_t seed)
    {
      for (auto& s : _s)                                      // splitmix64
      {
        std::uint64_t z = (seed += 0x9e3779b97f4a7c15ULL);
        z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
        z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
        s = z ^ (z >> 31);
      }
      _full = false;
    }

    /** Between 0 and 1, never exactly 0 */
    double uniform() { return (static_cast<double>(next() >> 11) + 0.5) * 0x1.0p-53; }

    double normal()
    {
      if (_full)
      {
        _full = false;
        return _spare;
      }
      double u, v, q;
      do
      {
        u = 2.0 * uniform() - 1.0;
        v = 2.0 * uniform() - 1.0;
        q = u * u + v * v;
      } while (q >= 1.0);
      const double f = std::sqrt(-2.0 * std::log(q) / q);
      _spare = v * f;
      _full = true;
      return u * f;
    }

    double exponential() { return -std::log(uniform()); }

    /** Inverse Gaussian distribution with this mean and shape (Michael, Schucany and Haas 1976) */
    double inverse_gaussian(double mean, double shape)
    {
      const double n = normal(), y = mean * n * n, a = 0.5 * y / shape;
      const double x = mean / (1.0 + a + std::sqrt(a * (2.0 + a)));       // the smaller root, without loss of digits
      return uniform() * (mean + x) <= mean ? x : mean * mean / x;
    }

  private:
    std::uint64_t _s[4];
    double _spare = 0.0;
    bool _full = false;

    std::uint64_t next()
    {
      const std::uint64_t out = _s[0] + _s[3], t = _s[1] << 17;
      _s[2] ^= _s[0];
      _s[3] ^= _s[1];
      _s[1] ^= _s[2];
      _s[0] ^= _s[3];
      _s[2] ^= t;
      _s[3] = (_s[3] << 45) | (_s[3] >> 19);
      return out;
    }
  };

  /** A walker goes from distance a to distance b of a target in the time h, with diffusion D. The probability that it was there on
      the way. This is exact for a flat target and any force that does not change on the way (Brownian bridge). */
  inline double touched(double a, double b, double Dh) { return a <= 0.0 || b <= 0.0 ? 1.0 : std::exp(-a * b / Dh); }

  /** When it was there for the first time, as a part of h, if it was. b can be negative: then it is behind the target. */
  inline double moment(double a, double b, double Dh, Random& r)
  {
    if (a <= 0.0) return 0.0;
    const double shape = a * a / (2.0 * Dh), far = std::fabs(b);
    double x;
    if (far < 1e-9 * a)
    {
      const double n = r.normal();
      x = shape / (n * n);
    }
    else x = r.inverse_gaussian(a / far, shape);
    return x / (1.0 + x);
  }
}
