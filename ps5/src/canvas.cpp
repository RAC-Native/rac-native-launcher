// ps5/src/canvas.cpp: canvas.h's drawing.
#include "canvas.h"

#include <algorithm>
#include <cmath>
#include <cstring>

#define STB_TRUETYPE_IMPLEMENTATION
#define STBTT_STATIC
#if defined(__GNUC__)
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-function"
#endif
#include "../third_party/stb_truetype.h"
#if defined(__GNUC__)
#pragma GCC diagnostic pop
#endif

namespace launcher {
namespace {
constexpr float kPi = 3.14159265f;

inline std::uint32_t blend(std::uint32_t d, Color c, unsigned a) {  // (a: 0 to 255, over an opaque picture)
    const unsigned k = a + (a >> 7), n = 256 - k;
    const unsigned r = ((d & 255) * n + c.r * k) >> 8, g = ((d >> 8 & 255) * n + c.g * k) >> 8, b = ((d >> 16 & 255) * n + c.b * k) >> 8;
    return r | g << 8 | b << 16 | 0xff000000u;
}
inline unsigned cover(float d) { return d >= 0.5f ? 255u : d <= -0.5f ? 0u : static_cast<unsigned>((d + 0.5f) * 255.0f); }  // (d: how far inside)

struct P {
    float x, y;
};
}  // namespace

Color hex(std::string_view s) {
    const auto d = [&](std::size_t i) -> int {
        const char c = i < s.size() ? s[i] : '0';
        return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : 0;
    };
    return {static_cast<std::uint8_t>(d(1) * 16 + d(2)), static_cast<std::uint8_t>(d(3) * 16 + d(4)), static_cast<std::uint8_t>(d(5) * 16 + d(6)), 255};
}

Color mix(Color a, Color b, float t) {
    t = std::clamp(t, 0.0f, 1.0f);
    const auto m = [t](int x, int y) { return static_cast<std::uint8_t>(static_cast<float>(x) + static_cast<float>(y - x) * t + 0.5f); };
    return {m(a.r, b.r), m(a.g, b.g), m(a.b, b.b), m(a.a, b.a)};
}

int next_code(std::string_view s, std::size_t& at) {
    const auto b = [&](std::size_t i) { return i < s.size() ? static_cast<unsigned char>(s[i]) : 0u; };
    const unsigned c = b(at);
    if (c < 0x80) return ++at, static_cast<int>(c);
    const int n = c >= 0xf0 ? 3 : c >= 0xe0 ? 2 : c >= 0xc0 ? 1 : 0;
    unsigned v = n == 3 ? c & 7 : n == 2 ? c & 15 : c & 31;
    ++at;
    for (int i = 0; i < n; ++i, ++at) {
        if ((b(at) & 0xc0) != 0x80) return 0xfffd;
        v = v << 6 | (b(at) & 63);
    }
    return n == 0 ? 0xfffd : static_cast<int>(v);
}

// ---- masks: SVG paths ----
void Mask::path(std::string_view d, float scale, float dx, float dy, float stroke) {
    std::vector<std::vector<P>> lines;
    P at{0, 0}, start{0, 0}, last{0, 0};
    char cmd = 0, before = 0;
    std::size_t i = 0;
    const auto number = [&](float& v) {
        while (i < d.size() && (d[i] == ' ' || d[i] == ',' || d[i] == '\n')) ++i;
        const std::string n(d.substr(i, 24));
        char* end = nullptr;
        v = std::strtof(n.c_str(), &end);
        if (end == n.c_str()) return false;
        i += static_cast<std::size_t>(end - n.c_str());
        return true;
    };
    const auto to = [&](P p) {
        if (lines.empty()) lines.push_back({at});
        lines.back().push_back(p);
        at = p;
    };
    const auto cubic = [&](P a, P b, P e) {
        const P s = at;
        for (int k = 1; k <= 20; ++k) {
            const float t = static_cast<float>(k) / 20, u = 1 - t;
            to({u * u * u * s.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * e.x, u * u * u * s.y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t * t * t * e.y});
        }
    };
    const auto quad = [&](P q, P e) {
        const P s = at;
        last = q;
        cubic({s.x + 2 * (q.x - s.x) / 3, s.y + 2 * (q.y - s.y) / 3}, {e.x + 2 * (q.x - e.x) / 3, e.y + 2 * (q.y - e.y) / 3}, e);
    };
    for (;;) {
        while (i < d.size() && (d[i] == ' ' || d[i] == ',' || d[i] == '\n')) ++i;
        if (i >= d.size()) break;
        if ((d[i] >= 'A' && d[i] <= 'Z')) cmd = d[i++];
        float a = 0, b = 0, c = 0, e = 0, f = 0, g = 0;
        const P s = at;
        const P mirror = {2 * s.x - last.x, 2 * s.y - last.y};
        if (cmd == 'Z') {
            to(start);
        } else if (cmd == 'M' && number(a) && number(b)) {
            at = start = {a, b};
            lines.push_back({at});
            before = 'M';
            cmd = 'L';  // (the pairs after it: lines)
            continue;
        } else if (cmd == 'L' && number(a) && number(b)) to({a, b});
        else if (cmd == 'H' && number(a)) to({a, s.y});
        else if (cmd == 'V' && number(a)) to({s.x, a});
        else if (cmd == 'C' && number(a) && number(b) && number(c) && number(e) && number(f) && number(g)) cubic({a, b}, {c, e}, {f, g}), last = {c, e};
        else if (cmd == 'S' && number(a) && number(b) && number(c) && number(e)) cubic(before == 'C' || before == 'S' ? mirror : s, {a, b}, {c, e}), last = {a, b};
        else if (cmd == 'Q' && number(a) && number(b) && number(c) && number(e)) quad({a, b}, {c, e});
        else if (cmd == 'T' && number(a) && number(b)) quad(before == 'Q' || before == 'T' ? mirror : s, {a, b});
        else break;
        before = cmd;
    }
    for (auto& l : lines)
        for (P& p : l) p = {p.x * scale + dx, p.y * scale + dy};

    if (stroke > 0) {
        const float r = stroke * scale / 2;
        for (const auto& l : lines)
            for (std::size_t k = 0; k + 1 < l.size(); ++k) {
                const P p = l[k], q = l[k + 1];
                const int x0 = std::max(0, static_cast<int>(std::min(p.x, q.x) - r - 1)), x1 = std::min(w - 1, static_cast<int>(std::max(p.x, q.x) + r + 1));
                const int y0 = std::max(0, static_cast<int>(std::min(p.y, q.y) - r - 1)), y1 = std::min(h - 1, static_cast<int>(std::max(p.y, q.y) + r + 1));
                const float vx = q.x - p.x, vy = q.y - p.y, len = vx * vx + vy * vy;
                for (int y = y0; y <= y1; ++y)
                    for (int x = x0; x <= x1; ++x) {
                        const float px = static_cast<float>(x) + 0.5f - p.x, py = static_cast<float>(y) + 0.5f - p.y;
                        const float t = len > 0 ? std::clamp((px * vx + py * vy) / len, 0.0f, 1.0f) : 0;
                        const unsigned v = cover(r - std::hypot(px - t * vx, py - t * vy));
                        std::uint8_t& m = a[static_cast<std::size_t>(y * w + x)];
                        m = static_cast<std::uint8_t>(std::max<unsigned>(m, v));
                    }
            }
        return;
    }
    // (the inside, not zero winding: 4 lines a pixel, their ends' share of a pixel exact)
    std::vector<std::pair<float, int>> cross;
    std::vector<float> row(static_cast<std::size_t>(w));
    for (int y = 0; y < h; ++y) {
        std::fill(row.begin(), row.end(), 0.0f);
        bool any = false;
        for (int sub = 0; sub < 4; ++sub) {
            const float sy = static_cast<float>(y) + (static_cast<float>(sub) + 0.5f) / 4;
            cross.clear();
            for (const auto& l : lines)
                for (std::size_t k = 0; k < l.size(); ++k) {
                    const P p = l[k], q = l[(k + 1) % l.size()];
                    if ((p.y <= sy) == (q.y <= sy)) continue;
                    cross.emplace_back(p.x + (sy - p.y) * (q.x - p.x) / (q.y - p.y), p.y < q.y ? 1 : -1);
                }
            std::sort(cross.begin(), cross.end());
            int wind = 0;
            for (std::size_t k = 0; k + 1 < cross.size(); ++k) {
                wind += cross[k].second;
                if (wind == 0) continue;
                const float x0 = std::clamp(cross[k].first, 0.0f, static_cast<float>(w)), x1 = std::clamp(cross[k + 1].first, 0.0f, static_cast<float>(w));
                for (int x = static_cast<int>(x0); x < w && static_cast<float>(x) < x1; ++x)
                    row[static_cast<std::size_t>(x)] += (std::min(x1, static_cast<float>(x + 1)) - std::max(x0, static_cast<float>(x))) / 4;
                any = true;
            }
        }
        if (any)
            for (int x = 0; x < w; ++x) {
                std::uint8_t& m = a[static_cast<std::size_t>(y * w + x)];
                m = static_cast<std::uint8_t>(std::max<float>(m, std::min(255.0f, row[static_cast<std::size_t>(x)] * 255.0f)));
            }
    }
}

// ---- fonts ----
struct Font::Info {
    stbtt_fontinfo f{};
};
Font::Font(std::vector<unsigned char> file) : file_(std::move(file)), info_(std::make_unique<Info>()) {
    ok_ = file_.size() > 100 && stbtt_InitFont(&info_->f, file_.data(), stbtt_GetFontOffsetForIndex(file_.data(), 0)) != 0;
}
Font::~Font() = default;
const Font::Glyph& Font::glyph(int code, int size, float scale) {
    Glyph& g = glyphs_[{code, size}];
    if (g.advance != 0 || !ok_) return g;
    const float s = stbtt_ScaleForMappingEmToPixels(&info_->f, static_cast<float>(size) * scale);
    int adv = 0, lsb = 0, x0 = 0, y0 = 0, x1 = 0, y1 = 0;
    stbtt_GetCodepointHMetrics(&info_->f, code, &adv, &lsb);
    stbtt_GetCodepointBitmapBox(&info_->f, code, s, s, &x0, &y0, &x1, &y1);
    g.x = x0, g.y = y0, g.w = x1 - x0, g.h = y1 - y0;
    g.advance = std::max(0.01f, static_cast<float>(adv) * s);
    if (g.w > 0 && g.h > 0) {
        g.a.resize(static_cast<std::size_t>(g.w * g.h));
        stbtt_MakeCodepointBitmap(&info_->f, g.a.data(), g.w, g.h, g.w, s, s, code);
    }
    return g;
}
float Font::kern(int a, int b, int size, float scale) const {
    return ok_ ? static_cast<float>(stbtt_GetCodepointKernAdvance(&info_->f, a, b)) * stbtt_ScaleForMappingEmToPixels(&info_->f, static_cast<float>(size) * scale) : 0;
}

// ---- the canvas ----
void Canvas::clip(Area a) {
    const int x1 = std::min(a.x + a.w, img.w), y1 = std::min(a.y + a.h, img.h);
    clip_.x = std::max(a.x, 0), clip_.y = std::max(a.y, 0);
    clip_.w = std::max(0, x1 - clip_.x), clip_.h = std::max(0, y1 - clip_.y);
}
void Canvas::copy(const Image& from) {
    for (int y = clip_.y; y < clip_.y + clip_.h; ++y) {
        const std::size_t at = static_cast<std::size_t>(y * img.w + clip_.x);
        std::memcpy(&img.px[at], &from.px[at], static_cast<std::size_t>(clip_.w) * sizeof(std::uint32_t));
    }
}
void Canvas::put(int x, int y, Color c, unsigned k) {
    std::uint32_t& d = img.px[static_cast<std::size_t>(y * img.w + x)];
    const unsigned a = k * c.a / 255;
    if (a >= 255) d = c.r | static_cast<std::uint32_t>(c.g) << 8 | static_cast<std::uint32_t>(c.b) << 16 | 0xff000000u;
    else if (a > 0) d = blend(d, c, a);
}

namespace {
// How far inside a rounded rectangle a point is
inline float inside(float px, float py, float x, float y, float w, float h, float r) {
    const float qx = std::fabs(px - (x + w / 2)) - (w / 2 - r), qy = std::fabs(py - (y + h / 2)) - (h / 2 - r);
    return r - (std::hypot(std::max(qx, 0.0f), std::max(qy, 0.0f)) + std::min(std::max(qx, qy), 0.0f));
}
}  // namespace

void Canvas::rect(float x, float y, float w, float h, Color c, float r) {
    x *= s_, y *= s_, w *= s_, h *= s_, r *= s_;
    const int x0 = left(std::floor(x)), x1 = right(std::ceil(x + w)), y0 = top(std::floor(y)), y1 = bottom(std::ceil(y + h));
    for (int j = y0; j < y1; ++j) {
        const float py = static_cast<float>(j) + 0.5f;
        const bool corner = py < y + r + 1 || py > y + h - r - 1;
        for (int i = x0; i < x1; ++i) {
            const float px = static_cast<float>(i) + 0.5f;
            put(i, j, c, corner || px < x + 1 || px > x + w - 1 ? cover(inside(px, py, x, y, w, h, r)) : 255);
        }
    }
}
void Canvas::frame(float x, float y, float w, float h, Color c, float r, float l) {
    x *= s_, y *= s_, w *= s_, h *= s_, r *= s_, l *= s_;
    const int x0 = left(std::floor(x)), x1 = right(std::ceil(x + w)), y0 = top(std::floor(y)), y1 = bottom(std::ceil(y + h));
    const int edge = static_cast<int>(std::ceil(std::max(r, l))) + 1, from = std::max(x0, static_cast<int>(std::floor(x)) + edge), to = static_cast<int>(std::ceil(x + w)) - edge;
    for (int j = y0; j < y1; ++j)
        for (int i = x0; i < x1; ++i) {
            if (i == from && j > static_cast<int>(y) + edge && j < static_cast<int>(y + h) - edge && to > i) i = to;  // (nothing in the middle)
            if (i >= x1) break;
            const float d = inside(static_cast<float>(i) + 0.5f, static_cast<float>(j) + 0.5f, x, y, w, h, r);
            put(i, j, c, std::min(cover(d), cover(l - d)));
        }
}
void Canvas::circle(float x, float y, float r, Color c) { rect(x - r, y - r, 2 * r, 2 * r, c, r); }
void Canvas::ring(float x, float y, float r, float l, Color c, int dashes, float turn) {
    x *= s_, y *= s_, r *= s_, l *= s_;
    const float o = r + l / 2;
    for (int j = top(y - o - 1); j < bottom(y + o + 2); ++j) {
        const float py = static_cast<float>(j) + 0.5f - y;
        const float in = r - l / 2 - 1, half = std::fabs(py) < in ? std::sqrt(in * in - py * py) : 0;
        const float wide = std::sqrt(std::max(0.0f, (o + 1) * (o + 1) - py * py));  // (nothing farther out)
        for (int i = left(x - wide - 1); i < right(x + wide + 2); ++i) {
            const float px = static_cast<float>(i) + 0.5f - x;
            if (half > 1 && px > -half && px < half) {
                i = static_cast<int>(x + half);
                continue;
            }
            unsigned k = cover(l / 2 - std::fabs(std::hypot(px, py) - r));
            if (k != 0 && dashes > 0) {
                const float t = (std::atan2(py, px) + turn) / (2 * kPi) * static_cast<float>(dashes), part = t - std::floor(t);
                k = k * cover((0.25f - std::fabs(part - 0.5f)) * 2 * kPi * r / static_cast<float>(dashes)) / 255;
            }
            put(i, j, c, k);
        }
    }
}
void Canvas::line(float x0, float y0, float x1, float y1, float width, Color c) {
    x0 *= s_, y0 *= s_, x1 *= s_, y1 *= s_, width *= s_;
    const float r = width / 2, vx = x1 - x0, vy = y1 - y0, len = vx * vx + vy * vy;
    for (int j = top(std::min(y0, y1) - r - 1); j < bottom(std::max(y0, y1) + r + 2); ++j)
        for (int i = left(std::min(x0, x1) - r - 1); i < right(std::max(x0, x1) + r + 2); ++i) {
            const float px = static_cast<float>(i) + 0.5f - x0, py = static_cast<float>(j) + 0.5f - y0;
            const float t = len > 0 ? std::clamp((px * vx + py * vy) / len, 0.0f, 1.0f) : 0;
            put(i, j, c, cover(r - std::hypot(px - t * vx, py - t * vy)));
        }
}
void Canvas::image(const Image& im, int x, int y, float alpha) {
    if (s_ != 1) x = static_cast<int>(std::lround(static_cast<float>(x) * s_)), y = static_cast<int>(std::lround(static_cast<float>(y) * s_));
    const unsigned k = static_cast<unsigned>(std::clamp(alpha, 0.0f, 1.0f) * 255 + 0.5f);
    for (int j = std::max(0, clip_.y - y); j < std::min(im.h, clip_.y + clip_.h - y); ++j)
        for (int i = std::max(0, clip_.x - x); i < std::min(im.w, clip_.x + clip_.w - x); ++i) {
            const std::uint32_t p = im.px[static_cast<std::size_t>(j * im.w + i)];
            if (k == 255 && p >> 24 == 255) img.px[static_cast<std::size_t>((y + j) * img.w + x + i)] = p;
            else if (p >> 24 != 0)
                put(x + i, y + j, {static_cast<std::uint8_t>(p), static_cast<std::uint8_t>(p >> 8), static_cast<std::uint8_t>(p >> 16), static_cast<std::uint8_t>(p >> 24)}, k);
        }
}
float Canvas::text(Font& f, float x, float y, std::string_view s, int size, Color c, float track) {
    x *= s_, y *= s_, track *= s_;
    const float from = x;
    int before = 0;
    for (std::size_t at = 0; at < s.size();) {
        const int code = next_code(s, at);
        if (before != 0) x += f.kern(before, code, size, s_);
        const Font::Glyph& g = f.glyph(code, size, s_);
        const int gx = static_cast<int>(std::lround(x)) + g.x, gy = static_cast<int>(std::lround(y)) + g.y;
        for (int j = std::max(0, clip_.y - gy); j < std::min(g.h, clip_.y + clip_.h - gy); ++j)
            for (int i = std::max(0, clip_.x - gx); i < std::min(g.w, clip_.x + clip_.w - gx); ++i)
                if (const std::uint8_t k = g.a[static_cast<std::size_t>(j * g.w + i)]; k != 0) put(gx + i, gy + j, c, k);
        x += g.advance + track;
        before = code;
    }
    return (x - from) / s_;
}
float Canvas::width(Font& f, std::string_view s, int size, float track) {
    track *= s_;
    float x = 0;
    int before = 0;
    for (std::size_t at = 0; at < s.size();) {
        const int code = next_code(s, at);
        if (before != 0) x += f.kern(before, code, size, s_);
        x += f.glyph(code, size, s_).advance + track;
        before = code;
    }
    return x / s_;
}
float Canvas::wrap(Font& f, float x, float y, float w, std::string_view s, int size, Color c, float leading, int max_lines) {
    std::string row;
    int rows = 0;
    const auto flush = [&] {
        text(f, x, y, row, size, c);
        y += leading;
        row.clear();
        ++rows;
    };
    for (std::size_t at = 0; at <= s.size() && rows < max_lines;) {
        const std::size_t end = std::min(s.find_first_of(" \n", at), s.size());
        const std::string word(s.substr(at, end - at));
        const std::string next = row.empty() ? word : row + " " + word;
        if (!row.empty() && width(f, next, size) > w) {
            if (rows + 1 == max_lines) row = fit(f, row + " ...........", size, w);
            flush();
            if (rows == max_lines) return y;
            row = word;
        } else {
            row = next;
        }
        if (end < s.size() && s[end] == '\n') flush();
        at = end + 1;
    }
    if (!row.empty() && rows < max_lines) flush();
    return y;
}
std::string Canvas::fit(Font& f, std::string_view s, int size, float w) {
    if (width(f, s, size) <= w) return std::string(s);
    std::string out;
    for (std::size_t at = 0; at < s.size();) {
        const std::size_t from = at;
        next_code(s, at);
        const std::string more = out + std::string(s.substr(from, at - from));
        if (width(f, more + "…", size) > w) break;
        out = more;
    }
    while (!out.empty() && out.back() == ' ') out.pop_back();
    return out + "…";
}

}  // namespace launcher
