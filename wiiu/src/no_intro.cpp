// wiiu/src/no_intro.cpp: intro.h's class for a console without the intro (its picture moves the whole screen, 60 times a second).
#include "../../ps5/src/intro.h"

namespace launcher {

Intro::Intro(const std::string&) {}
const Image& Intro::draw(Font&, float) { return scene_; }
void Intro::lay(Image&, const Image&, float) {}
}  // namespace launcher
