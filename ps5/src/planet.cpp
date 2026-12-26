// ps5/src/planet.cpp: planet.h's drawing.
#include "planet.h"

#include <algorithm>
#include <cmath>

namespace launcher {
namespace {
constexpr float kPi = 3.14159265f;

std::uint32_t pack(Color c) { return c.r | static_cast<std::uint32_t>(c.g) << 8 | static_cast<std::uint32_t>(c.b) << 16 | static_cast<std::uint32_t>(c.a) << 24; }
Color unpack(std::uint32_t p) { return {static_cast<std::uint8_t>(p), static_cast<std::uint8_t>(p >> 8), static_cast<std::uint8_t>(p >> 16), static_cast<std::uint8_t>(p >> 24)}; }

constexpr const char* kBand = "M0 58 Q100 42 200 60 V78 Q100 64 0 82Z M0 110 Q100 96 200 114 V128 Q100 112 0 132Z M0 150 Q100 138 200 154 V166 Q100 152 0 172Z";
constexpr const char* kLand =
    "M28 70 C48 38 92 50 96 76 C100 96 70 112 50 102 C34 96 22 86 28 70Z M108 122 C128 100 172 110 176 136 C178 158 150 172 124 162 C108 154 100 136 "
    "108 122Z M118 38 C134 30 156 38 152 54 C146 66 124 62 118 52Z M40 140 C52 128 74 134 72 150 C70 162 50 166 42 156Z";
constexpr const char* kCanyon =
    "M12 96 C44 84 60 112 96 100 S150 78 192 94 M28 136 C60 124 90 152 130 138 S170 124 188 140 M58 54 C80 48 100 66 126 54 M70 172 C96 162 120 178 150 168";
constexpr const char* kHot = "M38 58 L58 80 L52 100 L80 122 M120 46 L136 74 L162 84 M98 140 L116 160 L142 166 M150 110 L170 120";
constexpr const char* kCloud = "M8 48 C40 38 70 58 102 48 C122 42 140 50 156 44 M40 118 C70 108 96 124 128 114 M96 84 C120 76 150 88 186 78 M20 164 C50 156 80 172 110 162";
constexpr const char* kMark = "M70 82 C62 66 72 46 98 42 C124 38 142 52 140 74 C138 94 118 98 108 110 C102 117 102 124 102 132";
}  // namespace

Planet::Planet(const Json& look) {
    const float k = static_cast<float>(kTex) / 200;
    const auto layer = [&](Image& to, const char* path, Color c, float alpha, float stroke) {
        if (alpha <= 0) return;
        Mask m(kTex, kTex);
        for (const float dx : {-200.0f, 0.0f, 200.0f}) m.path(path, k, dx * k, 0, stroke);  // (it goes round)
        for (std::size_t i = 0; i < m.a.size(); ++i) {
            const float a = static_cast<float>(m.a[i]) / 255 * alpha;
            if (a <= 0) continue;
            const Color d = unpack(to.px[i]);
            Color r = mix(d, c, d.a == 0 ? 1 : a);
            r.a = static_cast<std::uint8_t>(std::max<float>(d.a, a * 255));
            to.px[i] = pack(r);
        }
    };
    if (!look) {
        mark_ = true;
        atmo_ = hex("#3EC0F0");
        std::fill(surface_.px.begin(), surface_.px.end(), pack(hex("#2AA6DE")));
        layer(surface_, "M22 120 C22 96 46 96 46 120 C46 144 22 144 22 120Z M140 56 C140 46 160 46 160 56 C160 66 140 66 140 56Z M146 132 C146 118 174 118 174 132 C174 146 146 146 146 132Z M66 168 C66 160 84 160 84 168 C84 176 66 176 66 168Z",
              hex("#0E78C2"), 0.45f, 0);
        return;
    }
    const auto col = [&](std::size_t i, const char* other) { return hex(look["colors"].at(i).str(other)); };
    const auto how = [&](const char* name) { return static_cast<float>(look["layers"][name].num()); };
    atmo_ = col(4, "#29D3C9");
    std::fill(surface_.px.begin(), surface_.px.end(), pack(col(0, "#204060")));
    layer(surface_, kBand, col(1, "#305070"), how("band"), 0);
    layer(surface_, kLand, col(2, "#406080"), how("land"), 0);
    layer(surface_, kCanyon, col(3, "#102030"), how("canyon"), 4.5f);
    if (const float city = how("city"); city > 0) {  // (lights)
        for (int y = 0; y < kTex; ++y)
            for (int x = 0; x < kTex; ++x) {
                const float u = std::fmod(static_cast<float>(x) / k, 7.0f), v = std::fmod(static_cast<float>(y) / k, 7.0f);
                const float a = std::clamp((0.8f - std::hypot(u - 2, v - 2.5f)) * k + 0.5f, 0.0f, 1.0f), b = std::clamp((0.6f - std::hypot(u - 5, v - 5.5f)) * k + 0.5f, 0.0f, 1.0f);
                std::uint32_t& p = surface_.px[static_cast<std::size_t>(y * kTex + x)];
                p = pack(mix(mix(unpack(p), hex("#FFD27A"), a * city), hex("#FFF0C0"), b * city));
            }
    }
    layer(surface_, kHot, col(5, "#FF5A1F"), how("hot"), 3);
    if (const float ice = how("ice"); ice > 0)  // (the poles)
        for (int y = 0; y < kTex; ++y)
            for (int x = 0; x < kTex; ++x) {
                const float edge = 0.115f + 0.018f * std::sin(static_cast<float>(x) * 2 * kPi / kTex * 3) + 0.010f * std::sin(static_cast<float>(x) * 2 * kPi / kTex * 7);
                const float v = static_cast<float>(y) / kTex, d = std::max(edge - v, v - (1 - edge * 0.85f)) * kTex;
                std::uint32_t& p = surface_.px[static_cast<std::size_t>(y * kTex + x)];
                p = pack(mix(unpack(p), hex("#F2F7FF"), std::clamp(d / 3 + 0.5f, 0.0f, 1.0f) * ice));
            }
    layer(clouds_, kCloud, {255, 255, 255, 255}, how("cloud"), 7);
}

void Planet::build(int size) {
    size_ = size;
    dots_.assign(static_cast<std::size_t>(size * size), {});
    out_ = Image(size, size);
    over_ = Image(size, size);
    const float c = static_cast<float>(size) / 2, r = c * 0.9f;
    for (int y = 0; y < size; ++y)
        for (int x = 0; x < size; ++x) {
            const float px = (static_cast<float>(x) + 0.5f - c) / r, py = (static_cast<float>(y) + 0.5f - c) / r, d = std::hypot(px, py);
            Dot& t = dots_[static_cast<std::size_t>(y * size + x)];
            t.cover = static_cast<std::uint8_t>(std::clamp((1 - d) * r + 0.5f, 0.0f, 1.0f) * 255);
            // the atmosphere round it
            const float out = (d - 1) * r / (0.1f * c);
            if (out > -0.2f && out < 1) {
                const float a = out < 0 ? 0.8f : 0.45f * (1 - out) * (1 - out);
                over_.px[static_cast<std::size_t>(y * size + x)] = pack(atmo_.alpha(a));
            }
            if (t.cover == 0) continue;
            const float k = std::min(1.0f, 0.9995f / std::max(d, 0.9995f)), qx = px * k, qy = py * k, qz = std::sqrt(std::max(0.0f, 1 - qx * qx - qy * qy));
            // (the axis leaning a little)
            const float ax = qx * 0.966f + qy * 0.259f, ay = -qx * 0.259f + qy * 0.966f;
            t.x = static_cast<std::uint16_t>((std::atan2(ax, qz) / kPi + 0.5f) * kTex);
            t.y = static_cast<std::uint16_t>(std::clamp(std::asin(std::clamp(ay, -1.0f, 1.0f)) / kPi + 0.5f, 0.0f, 0.999f) * kTex);
            const float light = -0.52f * qx - 0.55f * qy + 0.65f * qz;
            t.shade = static_cast<std::uint8_t>(std::clamp(0.82f - light * 1.15f, 0.0f, 0.86f) * 255);
            t.light = static_cast<std::uint8_t>(std::clamp(light - 0.72f, 0.0f, 0.3f) * 0.75f * 255);
        }
    if (mark_) {
        const float k = static_cast<float>(size) / 200;
        const auto lay = [&](const char* path, float stroke, Color col) {
            Mask m(size, size);
            m.path(path, k, 0, 0, stroke);
            for (std::size_t i = 0; i < m.a.size(); ++i)
                if (m.a[i] != 0) {
                    const Color d = unpack(over_.px[i]);
                    Color e = mix(d, col, d.a == 0 ? 1 : static_cast<float>(m.a[i]) / 255);
                    e.a = std::max(d.a, m.a[i]);
                    over_.px[i] = pack(e);
                }
        };
        lay(kMark, 32, hex("#0D3F86")), lay("M102 160 L102 160", 30, hex("#0D3F86"));
        lay(kMark, 20, hex("#F6D43A")), lay("M102 160 L102 160", 19, hex("#F0C81E"));
    }
}

const Image& Planet::draw(int size, float turn) {
    if (size != size_) build(size);
    const int spin = static_cast<int>((turn - std::floor(turn)) * 2 * kTex), drift = static_cast<int>((turn * 1.4f - std::floor(turn * 1.4f)) * 2 * kTex);
    for (std::size_t i = 0; i < dots_.size(); ++i) {
        const Dot& t = dots_[i];
        const std::uint32_t o = over_.px[i];
        if (t.cover == 0) {
            out_.px[i] = o;
            continue;
        }
        const std::size_t row = static_cast<std::size_t>(t.y) * kTex;
        const std::uint32_t s = surface_.px[row + static_cast<std::size_t>((t.x + spin) & (kTex - 1))], w = clouds_.px[row + static_cast<std::size_t>((t.x + drift) & (kTex - 1))];
        const unsigned dark = 255u - t.shade, cloud = w >> 24;
        const auto lit = [&](unsigned v) {
            v = (v * (255 - cloud) + 255 * cloud) / 255;
            v = v * dark / 255;
            return v + (255 - v) * t.light / 255;
        };
        unsigned r = lit(s & 255), g = lit(s >> 8 & 255), b = lit(s >> 16 & 255);
        if (const unsigned a = o >> 24; a != 0) {
            r = (r * (255 - a) + (o & 255) * a) / 255;
            g = (g * (255 - a) + (o >> 8 & 255) * a) / 255;
            b = (b * (255 - a) + (o >> 16 & 255) * a) / 255;
        }
        out_.px[i] = r | g << 8 | b << 16 | static_cast<std::uint32_t>(std::max<unsigned>(t.cover, o >> 24)) << 24;
    }
    return out_;
}

}  // namespace launcher
