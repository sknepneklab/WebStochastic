/* This file is part of WebStochastic. The engine as a class of a WebAssembly module. Functions that can fail return what went
   wrong, or an empty text. */

#include <emscripten/bind.h>

#include <memory>

#include "line.hpp"
#include "plane.hpp"
#include "space.hpp"

using namespace emscripten;
using namespace webstochastic;

namespace
{
  /** A copy, because the memory of the module can move when it grows */
  template <typename T> val copied(const char* type, const std::vector<T>& data) { return val::global(type).new_(val(typed_memory_view(data.size(), data.data()))); }
  double number(const val& o, const char* key) { return o[key].as<double>(); }
  int whole(const val& o, const char* key) { return static_cast<int>(std::lround(number(o, key))); }
  bool flag(const val& o, const char* key) { return o[key].as<bool>(); }
  Vec list(const val& o, const char* key) { return convertJSArrayToNumberVector<double>(o[key]); }

  /** Place of a word in a list of words */
  template <typename T> T word(const val& o, const char* key, std::initializer_list<const char*> words)
  {
    const std::string is = o[key].as<std::string>();
    int i = 0;
    for (const char* w : words)
    {
      if (is == w) return static_cast<T>(i);
      i++;
    }
    throw std::invalid_argument(std::string("Unknown ") + key + ": " + is);
  }

  LineSetup line_setup(const val& o)
  {
    LineSetup s;
    s.lo = number(o, "lo");
    s.hi = number(o, "hi");
    s.left = number(o, "left");
    s.right = number(o, "right");
    s.left_end = word<End>(o, "left_end", {"wall", "open", "target"});
    s.right_end = word<End>(o, "right_end", {"wall", "open", "target"});
    s.u0 = number(o, "u0");
    s.u1 = number(o, "u1");
    s.landscape = list(o, "landscape");
    s.profile = list(o, "profile");
    s.rule = number(o, "rule");
    s.D = number(o, "D");
    s.motion = word<Motion>(o, "motion", {"white", "coloured", "telegraph", "inertia"});
    s.memory = number(o, "memory");
    s.beads = whole(o, "beads");
    s.cells = whole(o, "cells");
    s.seed = whole(o, "seed");
    s.start = word<Start>(o, "start", {"point", "equilibrium", "even"});
    s.place = number(o, "place");
    s.width = number(o, "width");
    s.reset = number(o, "reset");
    s.dt = number(o, "dt");
    s.every = whole(o, "every");
    s.grows = flag(o, "grows");
    s.between = flag(o, "between");
    s.scheme = word<Scheme>(o, "scheme", {"heun", "splitting", "leimkuhler", "euler"});
    const val d = o["drive"];
    s.drive.kind = word<Drive::Kind>(d, "kind", {"none", "wave", "trap", "bit", "hand"});
    s.drive.strength = number(d, "strength");
    s.drive.period = number(d, "period");
    s.drive.c0 = number(d, "c0");
    s.drive.c1 = number(d, "c1");
    s.drive.k0 = number(d, "k0");
    s.drive.k1 = number(d, "k1");
    s.drive.duration = number(d, "duration");
    s.drive.rest = number(d, "rest");
    s.drive.best = flag(d, "best");
    s.drive.back = flag(d, "back");
    s.drive.again = flag(d, "again");
    s.drive.barrier = number(d, "barrier");
    s.drive.force = number(d, "force");
    return s;
  }

  PlaneSetup plane_setup(const val& o)
  {
    PlaneSetup s;
    s.half = number(o, "half");
    s.u = number(o, "u");
    s.points = whole(o, "points");
    s.landscape = list(o, "landscape");
    s.Dx = number(o, "Dx");
    s.Dy = number(o, "Dy");
    s.beads = whole(o, "beads");
    s.cells = whole(o, "cells");
    s.seed = whole(o, "seed");
    s.even = flag(o, "even");
    s.x = number(o, "x");
    s.y = number(o, "y");
    s.width = number(o, "width");
    s.target = flag(o, "target");
    s.tx = number(o, "tx");
    s.ty = number(o, "ty");
    s.radius = number(o, "radius");
    s.dt = number(o, "dt");
    s.every = whole(o, "every");
    s.between = flag(o, "between");
    return s;
  }

  SpaceSetup space_setup(const val& o)
  {
    SpaceSetup s;
    s.dimensions = whole(o, "dimensions");
    s.beads = whole(o, "beads");
    s.seed = whole(o, "seed");
    s.D = number(o, "D");
    s.radius = number(o, "radius");
    s.distance = number(o, "distance");
    s.tick = number(o, "tick");
    s.grows = flag(o, "grows");
    return s;
  }

  class Engine
  {
    template <typename F> static std::string attempt(F f)
    {
      try { f();  return ""; }
      catch (const std::exception& e) { std::string what = e.what();  return what.empty() ? "Something went wrong." : what; }
    }
    template <typename T> T* as() const { return dynamic_cast<T*>(_model.get()); }

  public:
    std::string make(const std::string& kind, const val& o)
    {
      return attempt([&]
      {
        if (kind == "line") _model = std::make_unique<Line>(line_setup(o));
        else if (kind == "plane") _model = std::make_unique<Plane>(plane_setup(o));
        else if (kind == "space") _model = std::make_unique<Space>(space_setup(o));
        else throw std::invalid_argument("There is no model " + kind + ".");
        _told = 0;
      });
    }
    /** Other settings for the same beads */
    std::string change(const val& o)
    {
      return attempt([&]
      {
        if (auto* m = as<Line>()) m->change(line_setup(o));
        else if (auto* m = as<Plane>()) m->change(plane_setup(o));
        else throw std::invalid_argument("This needs a new start.");
      });
    }
    void hand(double centre) { if (auto* m = as<Line>()) m->hand(centre); }
    void follow(int every) { _model->follow(every); }

    int run(int ticks) { return _model->run(ticks); }
    std::string message() const { return _model->message(); }

    // What there is to see
    val status() const
    {
      val o = val::object();
      for (const auto& [name, value] : _model->numbers()) o.set(name, value);
      o.set("time", _model->time());
      o.set("steps", static_cast<double>(_model->steps()));
      return o;
    }
    int dimensions() const { return _model->dimensions(); }
    val positions() const { std::vector<float> x;  _model->positions(x);  return copied("Float32Array", x); }
    val density() const { std::vector<float> x;  _model->density(x);  return copied("Float32Array", x); }
    val edges() const
    {
      if (auto* m = as<Line>()) return copied("Float64Array", m->edges());
      if (auto* m = as<Space>()) return copied("Float64Array", m->edges());
      return copied("Float64Array", Vec());
    }
    val current(int block) const { auto* m = as<Plane>();  return copied("Float32Array", m ? m->current(block) : std::vector<float>()); }
    val paths() { return copied("Float32Array", _model->take_paths()); }
    /** Arrivals that have not been told before: time and side, one after the other */
    val arrivals()
    {
      const Vec& a = _model->arrivals();
      const Vec fresh(a.begin() + static_cast<std::ptrdiff_t>(_told), a.end());
      _told = a.size();
      return copied("Float64Array", fresh);
    }
    val work() const { auto* m = as<Line>();  return copied("Float32Array", m ? m->work() : std::vector<float>()); }
    /** Stages of a protocol that have come to their end since the last time: [{ back, time, work }] */
    val runs()
    {
      val out = val::array();
      if (auto* m = as<Line>())
        for (const Run& r : m->take_runs())
        {
          val o = val::object();
          o.set("back", r.back);
          o.set("time", r.time);
          o.set("work", copied("Float32Array", r.work));
          out.call<void>("push", o);
        }
      return out;
    }
    val theory() const
    {
      auto* m = as<Line>();
      const Arrival a = m ? m->theory() : Arrival{-1.0, -1.0};
      val o = val::object();
      o.set("time", a.time);
      o.set("right", a.right);
      return o;
    }

  private:
    std::unique_ptr<Model> _model;
    std::size_t _told = 0;
  };
}

EMSCRIPTEN_BINDINGS(webstochastic)
{
  class_<Engine>("Engine")
    .constructor<>()
    .function("make", &Engine::make)
    .function("change", &Engine::change)
    .function("hand", &Engine::hand)
    .function("follow", &Engine::follow)
    .function("run", &Engine::run)
    .function("message", &Engine::message)
    .function("status", &Engine::status)
    .function("dimensions", &Engine::dimensions)
    .function("positions", &Engine::positions)
    .function("density", &Engine::density)
    .function("edges", &Engine::edges)
    .function("current", &Engine::current)
    .function("paths", &Engine::paths)
    .function("arrivals", &Engine::arrivals)
    .function("work", &Engine::work)
    .function("runs", &Engine::runs)
    .function("theory", &Engine::theory);
}
