#pragma once
// wiiu/src/watch.h: when an end has taken too long (ending.cpp's guard asks it at every beat; tests/watch.cpp).
//   asked:    the launcher asked to leave, or a game to start: counted from here on
//   refused:  the game did not start and the launcher stays: not counted any more
//   away:     the screens given back. Nothing counted: the console is closing us, or the person is in the HOME menu, for as long as they like
//   back:     in front again (HOME closed): counted from the start
//   over:     the console told us to end, or our main loop did: counted whatever the screens, and no way back
#include <mutex>

namespace launcher {

template <class Lock>  // (the console's own there: it must outlive the C library, the last part of what is watched)
class Watch {
public:
    explicit Watch(int beats) : limit_(beats) {}
    // (each says whether it changed anything)
    bool asked() { return set([this] { return !on_ && !fired_ && (on_ = true, away_ = false, count_ = 0, true); }); }
    bool refused() { return set([this] { return on_ && !over_ && !fired_ && (on_ = false, true); }); }
    bool away() { return set([this] { return on_ && !over_ && !away_ && (away_ = true); }); }
    bool back() { return set([this] { return on_ && !over_ && away_ && (away_ = false, count_ = 0, true); }); }
    bool over() { return set([this] { return !over_ && (on_ = over_ = true, count_ = 0, true); }); }
    // One beat of time: true once, when it has been too long
    bool beat() { return set([this] { return on_ && !fired_ && (over_ || !away_) && ++count_ >= limit_ && (fired_ = true); }); }

private:
    template <class F>
    bool set(F f) {
        const std::lock_guard<Lock> l(lock_);
        return f();
    }
    Lock lock_;
    const int limit_;
    int count_ = 0;
    bool on_ = false, away_ = false, over_ = false, fired_ = false;
};

}  // namespace launcher
