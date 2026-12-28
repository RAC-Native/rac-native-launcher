// wiiu/src/shrink.cpp: shrink.h's functions.
#include "shrink.h"

#include <algorithm>
#include <cmath>

namespace launcher {

Area together(Area a, Area b) {
    if (a.w == 0 || a.h == 0) return b;
    if (b.w == 0 || b.h == 0) return a;
    const int x = std::min(a.x, b.x), y = std::min(a.y, b.y);
    return {x, y, std::max(a.x + a.w, b.x + b.w) - x, std::max(a.y + a.h, b.y + b.h) - y};
}

void show_copy(const Image& im, Area a, std::uint32_t* out, int pitch) {
    for (int y = a.y; y < a.y + a.h; ++y) {
        const std::uint32_t* from = &im.px[static_cast<std::size_t>(y * im.w + a.x)];
        std::uint32_t* to = out + y * pitch + a.x;
        for (int x = 0; x < a.w; ++x) to[x] = __builtin_bswap32(from[x]);  // (an Image's dot is A, B, G, R from the top)
    }
}

std::vector<Shrink::Span> Shrink::spans(int from, int to) {
    std::vector<Span> out(static_cast<std::size_t>(to));
    const double k = static_cast<double>(from) / to;
    for (int i = 0; i < to; ++i) {
        Span& s = out[static_cast<std::size_t>(i)];
        const double a = i * k, b = a + k;
        s.first = static_cast<int>(a);
        s.count = std::clamp(static_cast<int>(std::ceil(b - 1e-9)) - s.first, 1, std::min(4, from - s.first));
        std::uint32_t left = 256;
        for (int j = 0; j < s.count; ++j) {
            const double part = (std::min<double>(b, s.first + j + 1) - std::max<double>(a, s.first + j)) / k;
            s.share[j] = j + 1 == s.count ? left : std::min(left, static_cast<std::uint32_t>(std::lround(part * 256)));
            left -= s.share[j];
        }
    }
    return out;
}

Shrink::Shrink(int from_w, int from_h, int w, int h) : across_(spans(from_w, w)), down_(spans(from_h, h)), rb_(static_cast<std::size_t>(from_w)), g_(static_cast<std::size_t>(from_w)) {}

Area Shrink::show(const Image& im, Area a, std::uint32_t* out, int pitch) {
    // (the small dots that cover the large ones from a to b)
    const auto touched = [](const std::vector<Span>& s, int from, int to) {
        const auto first = std::find_if(s.begin(), s.end(), [&](const Span& p) { return p.first + p.count > from; });
        const auto last = std::find_if(first, s.end(), [&](const Span& p) { return p.first >= to; });
        return std::pair{static_cast<int>(first - s.begin()), static_cast<int>(last - s.begin())};
    };
    if (a.w <= 0 || a.h <= 0) return {};
    const auto [x0, x1] = touched(across_, a.x, a.x + a.w);
    const auto [y0, y1] = touched(down_, a.y, a.y + a.h);
    if (x0 == x1 || y0 == y1) return {};
    const int from = across_[static_cast<std::size_t>(x0)].first, to = across_[static_cast<std::size_t>(x1 - 1)].first + across_[static_cast<std::size_t>(x1 - 1)].count;
    // (red and blue in one number, 16 bits each: 256 shares of 255 at most fit)
    for (int y = y0; y < y1; ++y) {
        const Span& v = down_[static_cast<std::size_t>(y)];
        for (int j = 0; j < v.count; ++j) {
            const std::uint32_t* row = &im.px[static_cast<std::size_t>((v.first + j) * im.w)];
            const std::uint32_t k = v.share[j];
            if (j == 0)
                for (int x = from; x < to; ++x) rb_[static_cast<std::size_t>(x)] = 0x800080 + (row[x] & 0xff00ff) * k, g_[static_cast<std::size_t>(x)] = 0x80 + (row[x] >> 8 & 255) * k;
            else
                for (int x = from; x < to; ++x) rb_[static_cast<std::size_t>(x)] += (row[x] & 0xff00ff) * k, g_[static_cast<std::size_t>(x)] += (row[x] >> 8 & 255) * k;
        }
        std::uint32_t* o = out + y * pitch;
        for (int x = x0; x < x1; ++x) {
            const Span& h = across_[static_cast<std::size_t>(x)];
            std::uint32_t rb = 0x800080, g = 0x80;  // (rounded)
            for (int i = 0; i < h.count; ++i) {
                const std::size_t c = static_cast<std::size_t>(h.first + i);
                rb += (rb_[c] >> 8 & 0xff00ff) * h.share[i], g += (g_[c] >> 8) * h.share[i];
            }
            rb = rb >> 8 & 0xff00ff, g >>= 8;
            o[x] = rb << 24 | g << 16 | (rb >> 8 & 0xff00) | 0xff;
        }
    }
    return {x0, y0, x1 - x0, y1 - y0};
}

}  // namespace launcher
