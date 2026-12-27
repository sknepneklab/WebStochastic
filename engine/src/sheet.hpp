/* This file is part of WebStochastic. The Fokker-Planck equation for beads that remember. Besides the place x there is a second
   variable q: the noise at this moment, or the velocity. The density depends on both. */

#pragma once

#include "chain.hpp"

namespace webstochastic
{
  enum class Motion { White, Coloured, Telegraph, Inertia };

  class Sheet
  {
  public:
    /** Even cells between two ends, each a wall or a target. memory: how long the noise lasts, or the mass.
        dt: the step in time. It is cut into shorter ones where needed. fall: how much energy a bead can gain on its way down.
        again: whether step() will be called with a rate of starting again. */
    void make(Motion motion, double left, double right, int n, bool left_target, bool right_target, const Function& force, double D, double memory, double dt, double fall, bool again);
    /** Same cells, another force */
    void push(const Function& force, double dt);
    void start(const Vec& cells);
    /** One step. Everything starts again at the rate `reset`, spread over the cells like `begin`. */
    void step(double reset, const Vec& begin);
    /** As in a chain: arrived at the left, all cells, arrived at the right */
    void marginal(Vec& out) const;

  private:
    /** The cell where something comes from, and how to look there: six neighbours, the first of them k, and their weights */
    struct From { int i, k;  double w[6]; };

    Motion _motion = Motion::Coloured;
    int _n = 0, _m = 0, _parts = 1;
    double _left = 0.0, _h = 1.0, _dt = 0.0, _rate = 0.0, _sigma = 1.0, _hq = 1.0, _gone_left = 0.0, _gone_right = 0.0;
    bool _left_target = false, _right_target = false, _first = true, _again = false;
    Vec _q, _p, _sum, _column;
    std::vector<From> _from, _kick, _half_kick;     // for moves along x, and for the push by a force along v
    Propagator _turn, _half;

    Chain turning() const;
    void prepare(const Function& force);
    static From look_at(double s, int n);
    /** Move what is in n cells. The sums of all to the left are looked up at the places where the edges come from. */
    static double looked(const From& f, const double* sums);
    void kick(const std::vector<From>& from);
    void turn(bool half);
    void move();
    /** Take a part of everything away, and give it back spread over the cells */
    void reset(double part, const Vec& cells);
    Vec weights() const;
  };
}
