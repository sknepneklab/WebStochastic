/* This file is part of WebStochastic. */

#include "space.hpp"

namespace webstochastic
{
  Space::Space(const SpaceSetup& setup) : _s(setup), _alive(setup.beads)
  {
    if (_s.dimensions < 1 || _s.dimensions > 3) throw std::invalid_argument("There are one, two or three dimensions.");
    if (!(_s.radius > 0.0) || !(_s.distance > _s.radius)) throw std::invalid_argument("The walkers have to start outside of the target.");
    if (_s.beads < 1 || _s.beads > 200000) throw std::invalid_argument("There can be between 1 and 200000 beads.");
    _random.start(_s.seed);
    _x.assign(3 * _s.beads, 0.0);
    for (int i = 0; i < _s.beads; i++) _x[3 * i] = _s.distance;
    _edges = make_edges(_s.radius, 2.0 * _s.distance, 400, false, true, 0.0, 1e12);
    _cells.assign(_edges.size() + 1, 0.0);
    const Vec p = spread(_edges, _s.distance, 0.0);
    std::copy(p.begin(), p.end(), _cells.begin() + 1);
  }

  void Space::tick()
  {
    const double length = _s.grows ? std::max(_s.tick, 0.02 * _time) : _s.tick, a = _s.radius, D = _s.D;
    for (int i = 0; i < _s.beads; i++)
    {
      double* x = &_x[3 * i];
      if (std::isnan(x[0])) continue;
      double r = std::sqrt(x[0] * x[0] + x[1] * x[1] + x[2] * x[2]);
      for (double gone = 0.0; gone < length;)
      {
        double h = length - gone;
        if (_s.dimensions == 2) h = std::min(h, std::max(0.004 * a * a, 0.02 * (r - a) * (r - a)) / D);
        const double s = std::sqrt(2.0 * D * h);
        for (int k = 0; k < _s.dimensions; k++) x[k] += s * _random.normal();
        const double q = _s.dimensions == 1 ? x[0] : std::sqrt(x[0] * x[0] + x[1] * x[1] + x[2] * x[2]);
        double p = touched(r - a, q - a, D * h);
        if (_s.dimensions == 3 && q > a)
        {
          // r times the density behaves as in one dimension. Paths through the centre are not possible.
          const double e = std::exp(-r * q / (D * h));
          p = (p - e) / (1.0 - e);
        }
        if (p >= 1.0 || (p > 1e-14 && _random.uniform() < p))
        {
          _arrivals.push_back(_time + gone + h * moment(r - a, q - a, D * h, _random));
          _arrivals.push_back(0.0);
          x[0] = x[1] = x[2] = GONE;
          _alive--;
          break;
        }
        r = q;
        gone += h;
      }
    }
    if (_prepared != length)
    {
      const double d = _s.dimensions - 1.0;
      _propagator.prepare(make_chain(_edges, [d](double r) { return -d * std::log(r); }, [D](double) { return D; }, true, false), length);
      _prepared = length;
    }
    _propagator.apply(_cells.data());
    _time += length;
    _steps++;
  }

  std::map<std::string, double> Space::numbers() const
  {
    double away = 0.0;
    for (int i = 0; i < _s.beads; i++)
    {
      const double* x = &_x[3 * i];
      if (!std::isnan(x[0])) away += (x[0] - _s.distance) * (x[0] - _s.distance) + x[1] * x[1] + x[2] * x[2];
    }
    return {{"alive", _alive}, {"left", _cells.front()}, {"right", 0.0}, {"away", away / std::max(1, _alive)}};
  }
}
