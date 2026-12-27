// ps5/src/intro.cpp: intro.h's opening.
#include "intro.h"

#include "files.h"

#include <emmintrin.h>

#include <algorithm>
#include <cmath>
#include <functional>
#include <thread>

namespace launcher {
namespace {
constexpr int kW = Canvas::kW, kH = Canvas::kH;
constexpr float kX = 960, kY = 432, kR = 275.4f;  // (the planet in the picture: scene.cpp's view 1)

float ease(float x) {
    x = std::clamp(x, 0.0f, 1.0f);
    return x * x * (3 - 2 * x);
}
float out(float x) {
    x = 1 - std::clamp(x, 0.0f, 1.0f);
    return 1 - x * x * x;
}
// The picture's rows shared among a few threads
void rows(const std::function<void(int, int)>& part) {
    constexpr int kParts = 5;
    std::thread t[kParts - 1];
    for (int i = 0; i < kParts - 1; ++i) t[i] = std::thread(part, kH * i / kParts, kH * (i + 1) / kParts);
    part(kH * (kParts - 1) / kParts, kH);
    for (std::thread& x : t) x.join();
}
}  // namespace

Intro::Intro(const std::string& picture) {
    const std::string s = read_file(picture, static_cast<std::size_t>(kW) * kH * 3);
    if (s.size() != static_cast<std::size_t>(kW) * kH * 3) return;
    scene_ = Image(kW, kH);
    for (std::size_t i = 0; i < scene_.px.size(); ++i)
        scene_.px[i] = static_cast<std::uint8_t>(s[3 * i]) | static_cast<std::uint32_t>(static_cast<std::uint8_t>(s[3 * i + 1])) << 8 |
                       static_cast<std::uint32_t>(static_cast<std::uint8_t>(s[3 * i + 2])) << 16 | 0xff000000u;
    ink_.assign(scene_.px.size(), 0);
}

void Intro::zoom(float z, float light) {
    const __m128i zero = _mm_setzero_si128(), dim = _mm_set1_epi16(static_cast<short>(std::clamp(light, 0.0f, 1.0f) * 256));
    rows([&](int from, int to) {
        for (int y = from; y < to; ++y) {
            const float sy = (static_cast<float>(y) - kY) / z + kY;
            const int y0 = std::clamp(static_cast<int>(sy), 0, kH - 2), fy = std::clamp(static_cast<int>((sy - static_cast<float>(y0)) * 256), 0, 256);
            const std::uint32_t *a = &scene_.px[static_cast<std::size_t>(y0) * kW], *b = a + kW;
            std::uint32_t* o = &c_.img.px[static_cast<std::size_t>(y) * kW];
            const __m128i wa = _mm_set1_epi16(static_cast<short>(256 - fy)), wb = _mm_set1_epi16(static_cast<short>(fy));
            int at = static_cast<int>(((0 - kX) / z + kX) * 65536);
            const int step = static_cast<int>(65536 / z);
            for (int x = 0; x < kW; ++x, at += step) {
                const int x0 = std::clamp(at >> 16, 0, kW - 2), fx = (at >> 8) & 255;
                const __m128i p = _mm_unpacklo_epi8(_mm_loadl_epi64(reinterpret_cast<const __m128i*>(a + x0)), zero);
                const __m128i q = _mm_unpacklo_epi8(_mm_loadl_epi64(reinterpret_cast<const __m128i*>(b + x0)), zero);
                const __m128i v = _mm_srli_epi16(_mm_add_epi16(_mm_mullo_epi16(p, wa), _mm_mullo_epi16(q, wb)), 8);
                const __m128i w = _mm_mullo_epi16(v, _mm_unpacklo_epi64(_mm_set1_epi16(static_cast<short>(256 - fx)), _mm_set1_epi16(static_cast<short>(fx))));
                const __m128i r = _mm_srli_epi16(_mm_mullo_epi16(_mm_srli_epi16(_mm_add_epi16(w, _mm_unpackhi_epi64(w, w)), 8), dim), 8);
                o[x] = static_cast<std::uint32_t>(_mm_cvtsi128_si32(_mm_packus_epi16(r, r))) | 0xff000000u;
            }
        }
    });
}

void Intro::trail(float z, float t) {
    // (an ellipse round the planet, scene.cpp's; the head goes from the far side to the front right)
    const float tc = std::cos(0.42f), ts = std::sin(0.42f), flight = std::clamp((t - 0.7f) / 2.1f, 0.0f, 1.0f);
    if (flight <= 0) return;
    const float head = 0.62f - 4.9f * (1 - (flight < 0.5f ? 2 * flight * flight : 1 - 2 * (1 - flight) * (1 - flight)));
    const auto place = [&](float a, float& x, float& y, bool& hidden) {
        const float u = std::cos(a) * 1.62f, v = std::sin(a) * 1.62f * 0.50f, dx = u * tc + v * ts, dy = -u * ts + v * tc;
        hidden = std::sin(a) > 0 && dx * dx + dy * dy < 1;
        x = kX + dx * kR * z, y = kY - dy * kR * z;
    };
    float x0 = 0, y0 = 0;
    bool h0 = false;
    place(head, x0, y0, h0);
    const float hx = x0, hy = y0;
    int left = kW, right = 0, top = kH, bottom = 0;
    constexpr float kFar = 26;
    for (int i = 1; i <= 230; ++i) {
        const float back = static_cast<float>(i) * 0.02f;
        float x1, y1;
        bool h1;
        place(head - back, x1, y1, h1);
        const float power = std::pow(1 - back / 4.6f, 1.6f) * std::min(1.0f, flight * 6);
        if (!h0 && !h1 && power > 0.01f) {
            const int ax = std::max(0, static_cast<int>(std::min(x0, x1) - kFar)), bx = std::min(kW, static_cast<int>(std::max(x0, x1) + kFar) + 1);
            const int ay = std::max(0, static_cast<int>(std::min(y0, y1) - kFar)), by = std::min(kH, static_cast<int>(std::max(y0, y1) + kFar) + 1);
            left = std::min(left, ax), right = std::max(right, bx), top = std::min(top, ay), bottom = std::max(bottom, by);
            const float ex = x1 - x0, ey = y1 - y0, len = std::max(ex * ex + ey * ey, 0.001f);
            for (int y = ay; y < by; ++y)
                for (int x = ax; x < bx; ++x) {
                    const float px = static_cast<float>(x) + 0.5f - x0, py = static_cast<float>(y) + 0.5f - y0, k = std::clamp((px * ex + py * ey) / len, 0.0f, 1.0f);
                    const float d2 = (px - k * ex) * (px - k * ex) + (py - k * ey) * (py - k * ey);
                    if (d2 >= kFar * kFar) continue;
                    // (a bright line of three dots, and its light)
                    const float glow = 1 - std::sqrt(d2) / kFar, v = power * (0.62f / (1 + d2 * 0.35f) + 0.38f * glow * glow * glow);
                    std::uint8_t& o = ink_[static_cast<std::size_t>(y) * kW + static_cast<std::size_t>(x)];
                    o = std::max(o, static_cast<std::uint8_t>(v * 255));
                }
        }
        x0 = x1, y0 = y1, h0 = h1;
    }
    for (int y = top; y < bottom; ++y)
        for (int x = left; x < right; ++x) {
            const std::size_t at = static_cast<std::size_t>(y) * kW + static_cast<std::size_t>(x);
            const unsigned v = ink_[at];
            if (v == 0) continue;
            ink_[at] = 0;
            std::uint32_t& p = c_.img.px[at];
            const unsigned white = v > 90 ? (v - 90) * 3 / 2 : 0;
            const unsigned r = std::min(255u, (p & 255) + white), g = std::min(255u, (p >> 8 & 255) + v * 9 / 10 + white / 2), b = std::min(255u, (p >> 16 & 255) + v + white / 2);
            p = r | g << 8 | b << 16 | 0xff000000u;
        }
    // the ship: a light, and what spreads as it arrives
    if (!h0 || flight < 1) {
        const float beat = 1 + 0.12f * std::sin(t * 23);
        for (const auto& [r, a] : {std::pair{22.0f, 0.10f}, {13.0f, 0.22f}, {7.0f, 0.55f}, {3.6f, 1.0f}})
            c_.circle(hx, hy, r * beat, hex(r > 8 ? "#4FE6EF" : "#F2FFFF").alpha(a * std::min(1.0f, flight * 6)));
    }
    if (const float a = (t - 2.8f) / 0.9f; a > 0 && a < 1) c_.ring(hx, hy, 20 + 330 * out(a), 5 * (1 - a) + 1, hex("#7CF3F5").alpha(0.55f * (1 - a) * (1 - a)));
}

const Image& Intro::draw(Font& font, float t) {
    const float z = 1 + 0.30f * (1 - out(t / 3.6f));
    zoom(z, ease(t / 1.0f));
    trail(z, t);
    // the name: from its middle out, each letter rising into its place
    static constexpr std::string_view kName = "RAC NATIVE";
    constexpr int kSize = 130;
    const float in = (t - 2.55f) / 1.1f;
    if (in > 0) {
        const float track = 37 + 26 * (1 - out(in * 0.8f));
        float x = kX - c_.width(font, kName, kSize, track) / 2 + track / 2;
        for (std::size_t i = 0; i < kName.size(); ++i) {
            const float late = std::fabs(static_cast<float>(i) - 4.5f) * 0.09f, k = ease((in - late) / 0.45f);
            const std::string_view one = kName.substr(i, 1);
            if (k > 0 && one != " ") {
                const float y = 980 + 26 * (1 - out((in - late) / 0.45f));
                c_.text(font, x + 3, y + 5, one, kSize, Color{0, 6, 18, 255}.alpha(0.55f * k));
                c_.text(font, x, y, one, kSize, mix(hex("#5FE9EE"), hex("#F2F7FF"), k).alpha(k));
            }
            x += c_.width(font, one, kSize, track);
        }
    }
    return c_.img;
}

void Intro::lay(Image& to, const Image& over, float alpha) {
    const __m128i zero = _mm_setzero_si128(), a = _mm_set1_epi16(static_cast<short>(alpha * 256)), b = _mm_set1_epi16(static_cast<short>(256 - static_cast<int>(alpha * 256)));
    rows([&](int from, int end) {
        for (std::size_t i = static_cast<std::size_t>(from) * kW; i < static_cast<std::size_t>(end) * kW; i += 4) {
            const __m128i p = _mm_loadu_si128(reinterpret_cast<const __m128i*>(&over.px[i])), q = _mm_loadu_si128(reinterpret_cast<const __m128i*>(&to.px[i]));
            const __m128i lo = _mm_srli_epi16(_mm_add_epi16(_mm_mullo_epi16(_mm_unpacklo_epi8(p, zero), a), _mm_mullo_epi16(_mm_unpacklo_epi8(q, zero), b)), 8);
            const __m128i hi = _mm_srli_epi16(_mm_add_epi16(_mm_mullo_epi16(_mm_unpackhi_epi8(p, zero), a), _mm_mullo_epi16(_mm_unpackhi_epi8(q, zero), b)), 8);
            _mm_storeu_si128(reinterpret_cast<__m128i*>(&to.px[i]), _mm_or_si128(_mm_packus_epi16(lo, hi), _mm_set1_epi32(static_cast<int>(0xff000000u))));
        }
    });
}

}  // namespace launcher
