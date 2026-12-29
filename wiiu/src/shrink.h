#pragma once
// wiiu/src/shrink.h: the launcher's picture on the two screens: copied on the television, made smaller for the GamePad. The screens' dots
// are 0xRRGGBBAA.
#include "../../ps5/src/canvas.h"

#include <cstdint>
#include <vector>

namespace launcher {

// The dots of `area` put in a screen's buffer of the picture's own size, `pitch` dots a row
void show_copy(const Image& im, Area area, std::uint32_t* out, int pitch);

// A picture made `w` x `h`, smaller: each dot is the mean of those it covers
class Shrink {
public:
    Shrink(int from_w, int from_h, int w, int h);
    // The part of the small picture that `area` of the large one touches, worked out and written; that part
    Area show(const Image& im, Area area, std::uint32_t* out, int pitch);

private:
    struct Span {
        int first = 0, count = 0;
        std::uint32_t share[4] = {};  // (of 256 in all)
    };
    static std::vector<Span> spans(int from, int to);
    std::vector<Span> across_, down_;
    std::vector<std::uint32_t> rb_, g_;  // (a row of the large picture's columns, already made shorter)
};

Area together(Area a, Area b);  // (the smallest that holds both)

}  // namespace launcher
