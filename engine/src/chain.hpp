/* This file is part of WebStochastic. The Fokker-Planck equation in one dimension becomes a chain of cells, and what is in them hops
   to the cells next to them. */

#pragma once

#include <complex>
#include <functional>

#include "spline.hpp"

namespace webstochastic
{
  using Function = std::function<double(double)>;

  /** What is in cell i goes to i + 1 at the rate up[i], and what is in i + 1 goes to i at the rate down[i]. From all cells but the first
      and the last, a part is lost at the rate `lost`. */
  struct Chain
  {
    Vec up, down;
    double lost = 0.0;
    int size() const { return static_cast<int>(up.size()) + 1; }
  };

  /** The chain for dp/dt = d/dx D exp(-phi) d/dx exp(phi) p in the cells between the edges. The first and the last cell of the chain
      are not in space: they collect what has reached a target at the left or right end. Nothing comes back from there.
      Without a target, an end is a wall. The equilibrium is exact, and so is a steady flow. */
  Chain make_chain(const Vec& edges, const Function& phi, const Function& diffusion, bool left, bool right);

  /** Moves p on by the time t: exp(t L) p with the Pade approximant (2, 3). This is of fifth order in t, and fast changes die out as
      they should, however long the step is (it is the stability function of Radau IIA). */
  class Propagator
  {
  public:
    void prepare(const Chain& chain, double t);
    void apply(double* p);
    /** The mean of exp(s L) p over all s from 0 to t: what a steady source p has become after the time t, for each unit that it gave */
    void gather(double* p);

  private:
    using Complex = std::complex<double>;
    int _n = 0;
    double _c1 = 0.0, _d1 = 0.0;
    Complex _c2, _d2;
    void solve(double* p, double c1, Complex c2);
    Vec _low1, _m1, _g1;
    std::vector<Complex> _low2, _m2, _g2, _y;
    Vec _x;
  };

  /** What can be said about first arrivals without following them in time, for a start that is spread over the cells like p. */
  struct Arrival
  {
    double time;                         // mean time until one of the targets is reached. Negative: never, or not finite
    double right;                        // part that gets to the right one
  };
  /** reset: rate of starting again from p */
  Arrival arrival(const Chain& chain, const Vec& p, double reset);
}
