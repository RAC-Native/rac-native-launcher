// wiiu/tests/watch.cpp: the guard's count (src/watch.h): an end that hangs is found, a normal one, a refused game and HOME never are.
#include "../src/watch.h"

#include <cstdio>

using Watch = launcher::Watch<std::mutex>;
namespace {
constexpr int kLimit = 100;
int bad = 0;
void is(bool ok, const char* what) {
    if (!ok) std::printf("FAIL: the guard: %s\n", what), ++bad;
}
int beats(Watch& w, int n) {  // how many it took to fire; 0: it did not
    for (int i = 1; i <= n; ++i)
        if (w.beat()) return i;
    return 0;
}
}  // namespace

int main() {
    { Watch w(kLimit); w.away(); w.back(); is(!beats(w, 10000), "nothing asked, HOME and back"); }
    { Watch w(kLimit); w.asked(); is(beats(w, 1000) == kLimit, "asked, no answer from the console"); is(!beats(w, 1000), "only once"); }
    { Watch w(kLimit); w.asked(); beats(w, 99); w.refused(); is(!beats(w, 10000), "a game refused"); w.asked(); is(beats(w, 1000) == kLimit, "asked again, from the start"); }
    { Watch w(kLimit); w.asked(); beats(w, 50); w.away(); is(!beats(w, 10000), "asked, then a long time in HOME"); w.back(); is(beats(w, 1000) == kLimit, "back from HOME, still no answer"); }
    { Watch w(kLimit); w.asked(); beats(w, 50); w.away(); beats(w, 50); w.over(); is(!beats(w, 99), "a normal end"); is(w.beat(), "an end that hangs"); }
    { Watch w(kLimit); w.away(); w.over(); is(beats(w, 1000) == kLimit, "closed from HOME, then hung"); }
    { Watch w(kLimit); w.over(); beats(w, 50); is(!w.over() && !w.refused() && !w.away() && !w.back(), "no way back"); is(beats(w, 1000) == 50, "the count kept"); }
    return bad != 0;
}
