#include <rac/ui/sdl_touch.h>
#include <cassert>

int main() {
    rac::ui::SdlTouch touch;
    SDL_Event e{};
    e.type = SDL_EVENT_MOUSE_BUTTON_DOWN;
    e.button.button = SDL_BUTTON_LEFT;
    e.button.which = SDL_TOUCH_MOUSEID;
    e.button.x = 50;
    e.button.y = 75;
    float x = 0, y = 0;
    touch.begin_frame();
    touch.event(e);
    e.type = SDL_EVENT_MOUSE_BUTTON_UP;
    touch.event(e);
    assert(touch.sample(0, x, y) == SDL_BUTTON_LMASK && x == 50 && y == 75);
    touch.begin_frame();
    assert(touch.sample(0, x, y) == 0);
    e.type = SDL_EVENT_MOUSE_BUTTON_DOWN;
    touch.event(e);
    x = 100;
    assert(touch.sample(SDL_BUTTON_LMASK, x, y) == SDL_BUTTON_LMASK && x == 100);
    e.type = SDL_EVENT_WINDOW_FOCUS_LOST;
    touch.event(e);
    assert(touch.sample(0, x, y) == 0);
    e.type = SDL_EVENT_MOUSE_BUTTON_DOWN;
    e.button.which = 1;
    touch.event(e);
    assert(touch.sample(0, x, y) == 0);
}
