/* This file is part of WebStochastic. Walkers without any force in one, two or three dimensions, and a round target. */

#pragma once

#include "model.hpp"

namespace webstochastic
{
  struct SpaceSetup
  {
    int dimensions = 3, beads = 1000, seed = 1;
    double D = 1.0, radius = 1.0, distance = 2.0;             // of the target, and of the start from its centre
    double tick = 0.02;
    bool grows = true;
  };

  /** Steps are as long as they can be. In one and three dimensions the chance to touch the target on the way is known exactly.
      In two dimensions steps near the target are short. */
  class Space : public Model
  {
  public:
    explicit Space(const SpaceSetup& setup);
    int dimensions() const override { return 3; }
    void positions(std::vector<float>& out) const override { out.assign(_x.begin(), _x.end()); }
    void density(std::vector<float>& out) const override { out.assign(_cells.begin(), _cells.end()); }
    const Vec& edges() const { return _edges; }               // distances from the centre
    std::map<std::string, double> numbers() const override;

  protected:
    void tick() override;
    bool sane() const override { return true; }

  private:
    SpaceSetup _s;
    Vec _x, _edges, _cells;
    int _alive;
    Propagator _propagator;
    double _prepared = -1.0;
  };
}
