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
    Color glow() const { return atmo_; }

private:
    static constexpr int kTex = 512;  // (a half turn's surface; the other half is the same)
    void build(int size);
    Image surface_{kTex, kTex}, clouds_{kTex, kTex};
    Color atmo_;
    bool mark_ = false;
    int size_ = 0;
    struct Dot {
        std::uint16_t x, y;       // the surface's point
        std::uint8_t shade, light;  // the light on it: darker by, lighter by
        std::uint8_t cover;
    };
    std::vector<Dot> dots_;
    Image out_, over_;
};

}  // namespace launcher
