/* This file is part of WebStochastic. */

#include "model.hpp"

#include <utility>

namespace webstochastic
{
  int Model::run(int ticks)
  {
    if (_ticks == 0) record();
    for (int k = 0; k < ticks; k++)
    {
      tick();
      _ticks++;
      if (_ticks % _every == 0) record();
      if (!sane())
      {
        _message = "The beads went out of control. A shorter time step may help.";
        return k;
      }
    }
    return ticks;
  }

  void Model::record()
  {
    positions(_now);
    const std::size_t n = std::min<std::size_t>(_now.size(), FOLLOWED * dimensions());
    if (_paths.size() > 200000) _paths.clear();
    _paths.push_back(static_cast<float>(_time));
    _paths.insert(_paths.end(), _now.begin(), _now.begin() + n);
  }

  Vec make_edges(double left, double right, int n, bool open_left, bool open_right, double longest_left, double longest_right)
  {
    const double h = (right - left) / n;
    Vec edges;
    auto beyond = [&](double from, double way, double longest) {
      Vec more;
      double step = h, x = from;
      const double far = 1e5 * (right - left);
      for (int i = 0; i < 320 && std::fabs(x - from) < far; i++)
      {
        step = std::min(1.05 * step, std::max(h, longest));
        more.push_back(x += way * step);
      }
      return more;
    };
    if (open_left)
    {
      const Vec more = beyond(left, -1.0, longest_left);
      edges.assign(more.rbegin(), more.rend());
    }
    for (int i = 0; i <= n; i++) edges.push_back(i == n ? right : left + i * h);
    if (open_right)
    {
      const Vec more = beyond(right, 1.0, longest_right);
      edges.insert(edges.end(), more.begin(), more.end());
    }
    return edges;
  }

  Vec spread(const Vec& edges, double place, double width)
  {
    const int n = static_cast<int>(edges.size()) - 1;
    Vec p(n, 0.0);
    auto centre = [&](int i) { return 0.5 * (edges[i] + edges[i + 1]); };
    if (width <= 0.0)
    {
      // Two cells, so that the mean is right
      int i = static_cast<int>(std::upper_bound(edges.begin(), edges.end(), place) - edges.begin()) - 1;
      i = std::clamp(i, 0, n - 1);
      if (place < centre(i) && i > 0) i--;
      if (i == n - 1 || place <= centre(0)) p[place <= centre(0) ? 0 : i] = 1.0;
      else
      {
        const double u = (place - centre(i)) / (centre(i + 1) - centre(i));
        p[i] = 1.0 - u;
        p[i + 1] = u;
      }
      return p;
    }
    double sum = 0.0;
    for (int i = 0; i < n; i++) sum += p[i] = 0.5 * (std::erf((edges[i + 1] - place) / (width * M_SQRT2)) - std::erf((edges[i] - place) / (width * M_SQRT2)));
    for (double& x : p) x /= sum;
    return p;
  }
}
