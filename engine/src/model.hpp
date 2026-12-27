/* This file is part of WebStochastic. What all models have in common: many beads that do not know of each other, and the
   Fokker-Planck equation for the same motion. The friction of a bead is 1, so its diffusion D is also the temperature. */

#pragma once

#include <limits>
#include <map>
#include <stdexcept>
#include <string>

#include "chain.hpp"
#include "random.hpp"

namespace webstochastic
{
  /** A bead that has reached a target */
  constexpr double GONE = std::numeric_limits<double>::quiet_NaN();

  class Model
  {
  public:
    virtual ~Model() = default;

    /** Move on by a few ticks. A tick is several steps of the beads and one of the Fokker-Planck equation. Returns how many were made. */
    int run(int ticks);
    double time() const { return _time; }
    long steps() const { return _steps; }
    const std::string& message() const { return _message; }

    /** Coordinates of a bead */
    virtual int dimensions() const = 0;
    virtual void positions(std::vector<float>& out) const = 0;
    /** What is in every cell. Its shape depends on the model. */
    virtual void density(std::vector<float>& out) const = 0;
    virtual std::map<std::string, double> numbers() const = 0;

    /** Arrivals at a target, in the order in which they were found: time, and 0 for the left or 1 for the right target */
    const Vec& arrivals() const { return _arrivals; }

    /** Paths of the first few beads. Each row has the time and then the places. */
    void follow(int every) { _every = std::max(1, every); }
    std::vector<float> take_paths() { return std::exchange(_paths, {}); }
    static constexpr int FOLLOWED = 12;

  protected:
    virtual void tick() = 0;
    virtual bool sane() const = 0;
    void record();

    double _time = 0.0;
    long _steps = 0;
    Random _random;
    Vec _arrivals;

  private:
    int _every = 1;
    long _ticks = 0;
    std::vector<float> _paths, _now;
    std::string _message;
  };

  /** Edges of cells between two places. An open end goes on far beyond, with cells that become longer and longer, but not longer than
      `longest`. Both bounds are moved to the real ends. */
  Vec make_edges(double left, double right, int n, bool open_left, bool open_right, double longest_left, double longest_right);

  /** One, spread over the cells: at one place, or as a bell with this width */
  Vec spread(const Vec& edges, double place, double width);
}
