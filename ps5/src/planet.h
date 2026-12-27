#pragma once
// ps5/src/planet.h: a planet from its look (games/<id>.json's planets), turning: the desktop launcher's surface layers
// (src/renderer/src/components/Planet.tsx) on a ball.
#include "canvas.h"
#include "json.h"

namespace launcher {

class Planet {
public:
    explicit Planet(const Json& look);  // (null: the uncharted one, a question mark)
    // The planet `size` pixels wide, `turn` a share of a whole turn; kept for the next call with the same size
    const Image& draw(int size, float turn);
    Image small(int size, float turn);  // (drawn four times as large, then made smaller: for one that stands still)
    Color glow() const { return atmo_; }

private:
    static constexpr int kTex = 512;  // (a half turn's surface; the other half is the same)
    void build(int size);
    Image surface_{kTex, kTex}, clouds_{kTex, kTex};
    Color atmo_;
    bool mark_ = false;
    int size_ = 0, half_ = -1;  // (the half drawn last; -1: none)
    struct Dot {
        std::uint16_t x, y;       // the surface's point, in 128ths of its dots
        std::uint8_t shade, light;  // the light on it: darker by, lighter by
        std::uint8_t alpha;       // the ball's edge and the glow round it
        bool ball;
    };
    std::vector<Dot> dots_;
    Image out_, over_;            // (over_: what is laid over the ball)
};

}  // namespace launcher
