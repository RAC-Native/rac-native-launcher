#pragma once
// ps5/src/intro.h: the launcher's opening: the scene of the app's pictures (art/scene.cpp, launcher/intro.rgb) coming near, a ship's
// trail drawn round the planet, the name letter by letter, then the menu.
#include "canvas.h"

#include <string>

namespace launcher {

class Intro {
public:
    static constexpr float kLeave = 4.7f, kSeconds = 5.3f;  // (the menu comes in from kLeave on)
    explicit Intro(const std::string& picture);
    bool ok() const { return !scene_.px.empty(); }
    const Image& draw(Font& font, float t);
    // `over` faded on the menu's picture: how much of it is left at t
    static float left(float t) { return t <= kLeave ? 1.0f : t >= kSeconds ? 0.0f : 1 - (t - kLeave) / (kSeconds - kLeave); }
    static void lay(Image& to, const Image& over, float alpha);

private:
    void zoom(float z, float light);
    void trail(float z, float t);
    Image scene_{0, 0};
    std::vector<std::uint8_t> ink_;
    Canvas c_;
};

}  // namespace launcher
