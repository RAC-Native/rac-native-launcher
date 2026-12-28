#pragma once
// ps5/src/canvas.h: the launcher's picture, drawn by the CPU: rectangles, circles, SVG paths, images and text. The places and sizes
// are always those of a picture of 1920 x 1080; the dots can be fewer (a scale of 2/3: 1280 x 720).
#include <algorithm>
#include <cstdint>
#include <map>
#include <memory>
#include <string>
#include <string_view>
#include <vector>

namespace launcher {

struct Color {
    std::uint8_t r = 0, g = 0, b = 0, a = 255;
    Color alpha(float k) const { return {r, g, b, static_cast<std::uint8_t>(static_cast<float>(a) * k + 0.5f)}; }
};
Color hex(std::string_view s);  // "#RRGGBB"
Color mix(Color a, Color b, float t);

// A picture: a pixel is R, G, B, A in memory (the display's order), its colour not multiplied by A
struct Image {
    int w = 0, h = 0;
    std::vector<std::uint32_t> px;
    Image() = default;
    Image(int w_, int h_, std::uint32_t c = 0) : w(w_), h(h_), px(static_cast<std::size_t>(w_) * static_cast<std::size_t>(h_), c) {}
};

// A coverage mask, 0 to 255, for shapes with smooth edges
struct Mask {
    int w = 0, h = 0;
    std::vector<std::uint8_t> a;
    Mask(int w_, int h_) : w(w_), h(h_), a(static_cast<std::size_t>(w_) * static_cast<std::size_t>(h_)) {}
    // An SVG path's inside (M L H V C S Q T Z, absolute), scaled then moved; `stroke` > 0: its line of that width, round ends
    void path(std::string_view d, float scale, float dx, float dy, float stroke = 0);
};

class Font {
public:
    explicit Font(std::vector<unsigned char> file);
    ~Font();
    struct Glyph {
        int x = 0, y = 0, w = 0, h = 0;
        float advance = 0;
        std::vector<std::uint8_t> a;
    };
    const Glyph& glyph(int code, int size, float scale);  // (always the same scale: a font is one canvas's)
    float kern(int a, int b, int size, float scale) const;
    bool ok() const { return ok_; }

private:
    struct Info;
    std::vector<unsigned char> file_;
    std::unique_ptr<Info> info_;
    bool ok_ = false;
    std::map<std::pair<int, int>, Glyph> glyphs_;
};

struct Area {  // (in dots)
    int x = 0, y = 0, w = 0, h = 0;
};

class Canvas {
public:
    static constexpr int kW = 1920, kH = 1080;
    explicit Canvas(float scale = 1) : img(static_cast<int>(kW * scale + 0.5f), static_cast<int>(kH * scale + 0.5f)), s_(scale), clip_{0, 0, img.w, img.h} {}
    Image img;

    int dots(float length) const { return static_cast<int>(length * s_ + 0.5f); }
    void clip(Area a);  // (nothing drawn outside it)
    void whole() { clip_ = {0, 0, img.w, img.h}; }
    void copy(const Image& from);  // (a whole picture, as large as this one)
    void rect(float x, float y, float w, float h, Color c, float radius = 0);
    void frame(float x, float y, float w, float h, Color c, float radius = 0, float line = 1);
    void circle(float x, float y, float r, Color c);
    void ring(float x, float y, float r, float line, Color c, int dashes = 0, float turn = 0);
    void line(float x0, float y0, float x1, float y1, float width, Color c);
    void image(const Image& im, int x, int y, float alpha = 1);  // (its own dots, one for one)
    // Text from its baseline's left end; the width drawn. track: added between letters
    float text(Font& f, float x, float y, std::string_view s, int size, Color c, float track = 0);
    float width(Font& f, std::string_view s, int size, float track = 0);
    void right(Font& f, float x, float y, std::string_view s, int size, Color c) { text(f, x - width(f, s, size), y, s, size, c); }
    void center(Font& f, float x, float y, std::string_view s, int size, Color c) { text(f, x - width(f, s, size) / 2, y, s, size, c); }
    // In lines of at most `w`; the baseline after the last one
    float wrap(Font& f, float x, float y, float w, std::string_view s, int size, Color c, float leading, int max_lines = 99);
    std::string fit(Font& f, std::string_view s, int size, float w);  // (cut with an ellipsis)

private:
    void put(int x, int y, Color c, unsigned cover);
    // The dots a shape may touch, inside the clip
    int left(float v) const { return std::max(clip_.x, static_cast<int>(v)); }
    int top(float v) const { return std::max(clip_.y, static_cast<int>(v)); }
    int right(float v) const { return std::min(clip_.x + clip_.w, static_cast<int>(v)); }
    int bottom(float v) const { return std::min(clip_.y + clip_.h, static_cast<int>(v)); }
    float s_ = 1;
    Area clip_;
};

int next_code(std::string_view s, std::size_t& at);  // (UTF-8)

}  // namespace launcher
