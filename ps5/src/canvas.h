#pragma once
// ps5/src/canvas.h: the launcher's picture, 1920 x 1080, drawn by the CPU: rectangles, circles, SVG paths, images and text.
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
    const Glyph& glyph(int code, int size);
    float kern(int a, int b, int size) const;
    bool ok() const { return ok_; }

private:
    struct Info;
    std::vector<unsigned char> file_;
    std::unique_ptr<Info> info_;
    bool ok_ = false;
    std::map<std::pair<int, int>, Glyph> glyphs_;
};

class Canvas {
public:
    static constexpr int kW = 1920, kH = 1080;
    Image img{kW, kH};

    void copy(const Image& from) { img.px = from.px; }  // (a whole picture, kW x kH)
    void rect(float x, float y, float w, float h, Color c, float radius = 0);
    void frame(float x, float y, float w, float h, Color c, float radius = 0, float line = 1);
    void circle(float x, float y, float r, Color c);
    void ring(float x, float y, float r, float line, Color c, int dashes = 0, float turn = 0);
    void line(float x0, float y0, float x1, float y1, float width, Color c);
    void image(const Image& im, int x, int y, float alpha = 1);
    void mask(const Mask& m, int x, int y, Color c);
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
};

int next_code(std::string_view s, std::size_t& at);  // (UTF-8)

}  // namespace launcher
