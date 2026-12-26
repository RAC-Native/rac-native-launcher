// Run against SDL3 on the build host with the JDK's include and include/linux directories.
#include <assert.h>
#include "sdlboot.c"

static int cross;
static void capture_cross(int held) { cross = held; }

int main(void) {
    set_touch_dpad = capture_cross;
    assert(attach_pad());
    SDL_Gamepad *dev = SDL_OpenGamepad(SDL_GetJoystickID(pad));
    assert(dev);
    const SDL_GamepadButton expected[] = {
        SDL_GAMEPAD_BUTTON_SOUTH, SDL_GAMEPAD_BUTTON_EAST, SDL_GAMEPAD_BUTTON_WEST,
        SDL_GAMEPAD_BUTTON_NORTH, SDL_GAMEPAD_BUTTON_LEFT_SHOULDER, SDL_GAMEPAD_BUTTON_RIGHT_SHOULDER,
        SDL_GAMEPAD_BUTTON_BACK, SDL_GAMEPAD_BUTTON_START, SDL_GAMEPAD_BUTTON_INVALID,
        SDL_GAMEPAD_BUTTON_LEFT_STICK, SDL_GAMEPAD_BUTTON_RIGHT_STICK, SDL_GAMEPAD_BUTTON_DPAD_UP,
        SDL_GAMEPAD_BUTTON_DPAD_RIGHT, SDL_GAMEPAD_BUTTON_DPAD_DOWN, SDL_GAMEPAD_BUTTON_DPAD_LEFT,
    };
    for (int i = 0; i < 17; i++) {
        if (i == 8) continue;  // no guide key on the overlay
        Java_it_racnative_launcher_TouchPad_send(NULL, NULL, 1 << i, 1, -1, .6f, -.6f);
        SDL_UpdateGamepads();
        if (i < 15) assert(SDL_GetGamepadButton(dev, expected[i]));
        else assert(SDL_GetGamepadAxis(dev, i == 15 ? SDL_GAMEPAD_AXIS_LEFT_TRIGGER : SDL_GAMEPAD_AXIS_RIGHT_TRIGGER) > 32000);
        assert(!!cross == (i >= 11 && i <= 14));
        assert(SDL_GetGamepadAxis(dev, SDL_GAMEPAD_AXIS_LEFTX) == 32767);
        assert(SDL_GetGamepadAxis(dev, SDL_GAMEPAD_AXIS_LEFTY) == -32767);
        assert(SDL_GetGamepadAxis(dev, SDL_GAMEPAD_AXIS_RIGHTX) > 19000);
        assert(SDL_GetGamepadAxis(dev, SDL_GAMEPAD_AXIS_RIGHTY) < -19000);
        Java_it_racnative_launcher_TouchPad_send(NULL, NULL, 0, 0, 0, 0, 0);
        SDL_UpdateGamepads();
        assert(!cross);
        for (int a = 0; a < 6; a++) assert(SDL_GetGamepadAxis(dev, a) == 0);
        for (int a = 0; a < 15; a++) assert(!SDL_GetGamepadButton(dev, a));
    }
    // Press and lift between two SDL polls. A tap must register exactly once.
    Java_it_racnative_launcher_TouchPad_send(NULL,NULL,1 | (1 << 14) | (1 << 15),0,0,0,0);
    Java_it_racnative_launcher_TouchPad_send(NULL,NULL,0,0,0,0,0);
    SDL_UpdateGamepads();
    assert(SDL_GetGamepadButton(dev, SDL_GAMEPAD_BUTTON_SOUTH));
    assert(SDL_GetGamepadButton(dev, SDL_GAMEPAD_BUTTON_DPAD_LEFT) && cross);
    assert(SDL_GetGamepadAxis(dev, SDL_GAMEPAD_AXIS_LEFT_TRIGGER) > 32000);
    SDL_UpdateGamepads();
    assert(!SDL_GetGamepadButton(dev, SDL_GAMEPAD_BUTTON_SOUTH));
    assert(!SDL_GetGamepadButton(dev, SDL_GAMEPAD_BUTTON_DPAD_LEFT) && !cross);
    assert(!SDL_GetGamepadAxis(dev, SDL_GAMEPAD_AXIS_LEFT_TRIGGER));
    Java_it_racnative_launcher_TouchPad_send(NULL,NULL,1,0,0,0,0);
    Java_it_racnative_launcher_TouchPad_send(NULL,NULL,-1,0,0,0,0);
    SDL_UpdateGamepads();
    assert(!SDL_GetGamepadButton(dev, SDL_GAMEPAD_BUTTON_SOUTH));
    SDL_CloseGamepad(dev);
    SDL_Quit();
    return 0;
}
