/* This file is part of WebStochastic. Beads in a plane with a landscape. The noise can be stronger in one direction than in the other. */

#pragma once

#include "model.hpp"

namespace webstochastic
{
  struct PlaneSetup
  {
    double half = 3.0;                                        // walls at -half and half
    double u = 3.2;                                           // the landscape is given from -u to u, on (points + 1)^2 places
    int points = 0;
    Vec landscape;
    double Dx = 1.0, Dy = 1.0;
    int beads = 1000, cells = 128, seed = 1;
    bool even = false;
    double x = 0.0, y = 0.0, width = 0.0;
    bool target = false;
    double tx = 0.0, ty = 0.0, radius = 0.3;
    double dt = 0.002;
    int every = 8;
    bool between = true;
  };

  class Plane : public Model
  {
  public:
    explicit Plane(const PlaneSetup& setup);
    void change(const PlaneSetup& setup);

    int dimensions() const override { return 2; }
    void positions(std::vector<float>& out) const override { out.assign(_x.begin(), _x.end()); }
    void density(std::vector<float>& out) const override { out.assign(_p.begin(), _p.end()); }
    std::map<std::string, double> numbers() const override;
    /** Flow of probability, averaged over squares of cells. Two numbers for each of (cells / block)^2 places */
    std::vector<float> current(int block) const;

  protected:
    void tick() override;
    bool sane() const override;

  private:
    PlaneSetup _s;
    Spline2 _u;
    Vec _x, _from, _p, _q;
    int _alive;
    double _arrived = 0.0;
    std::vector<Chain> _rows, _columns;
    std::vector<Propagator> _along, _across;
    std::vector<int> _inside;

    void prepare();
    double centre(int i) const { return -_s.half + (i + 0.5) * 2.0 * _s.half / _s.cells; }
    Chain line(int k, bool row) const;
    void turn();
  };
}
