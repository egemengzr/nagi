#include "input/Controller.hpp"
#include <iostream>
#include <cstdlib>

#define CHECK(expr) do { if (!(expr)) { std::cerr << "Failed: " #expr << '\n'; return EXIT_FAILURE; } } while (false)

int main() {
    using namespace nagi;
    using enum Action;
    CHECK(move(0, 6, 3, Left) == 0);
    CHECK(move(2, 6, 3, Right) == 2);
    CHECK(move(3, 6, 3, Left) == 3);
    CHECK(move(2, 5, 3, Down) == 4);
    CHECK(move(4, 5, 3, Down) == 4);
    CHECK(move(4, 5, 3, Up) == 1);
    CHECK(move(1, 5, 3, Right) == 2);
    CHECK(move(0, 0, 0, Up) == 0);

    Mapping pad;
    Sample a{}, b{}, home{}, right{}, down{}, drift{};
    home.buttons = 32;
    a.buttons = 8;
    b.buttons = 1;
    right.axes[3] = -30000;
    down.axes[2] = 30000;
    drift.axes[3] = 6000;
    CHECK(pad.update(a, 0) == None);
    CHECK(pad.step() == Mapping::Step::A);
    for (auto sample : {a, a, b, right, right, down}) {
        CHECK(pad.update({}, 1) == None);
        CHECK(pad.update(sample, 2) == None);
    }
    CHECK(pad.step() == Mapping::Step::Home);
    for (auto sample : {a, b, home}) {
        CHECK(pad.update({}, 3) == None);
        CHECK(pad.update(sample, 3) == None);
    }
    CHECK(pad.step() == Mapping::Step::Ready);
    CHECK(pad.update(home, 3) == None);
    CHECK(pad.update({}, 3) == None);
    CHECK(pad.update(home, 3) == Home);
    CHECK(pad.update(home, 3) == None);
    CHECK(pad.update(drift, 3) == None);
    CHECK(pad.update(right, 10) == Right);
    CHECK(pad.update(right, 409) == None);
    CHECK(pad.update(right, 410) == Right);
    CHECK(pad.update(right, 559) == None);
    CHECK(pad.update(right, 560) == Right);
    CHECK(pad.update({}, 600) == None);
    CHECK(pad.update(down, 620) == Down);
    CHECK(pad.update({}, 640) == None);
    CHECK(pad.update(a, 650) == Select);
    CHECK(pad.update(a, 660) == None);
    pad.pause();
    CHECK(pad.update(b, 670) == None);
    CHECK(pad.update({}, 680) == None);
    CHECK(pad.update(b, 690) == Back);
    // Slow movement crosses the hysteresis band for several frames before
    // reaching the threshold. Only an accepted direction consumes the gesture.
    Mapping gradual;
    for (auto sample : {Sample{}, a, Sample{}, b, Sample{}})
        CHECK(gradual.update(sample, 0) == None);
    CHECK(gradual.step() == Mapping::Step::Right);
    Sample sweep{};
    for (int value : {6000, 10000, 13500, 19500, 20000}) {
        sweep.axes[3] = -value;
        CHECK(gradual.update(sweep, 1) == None);
    }
    CHECK(gradual.step() == Mapping::Step::Down);
    CHECK(gradual.update(down, 2) == None);
    CHECK(gradual.step() == Mapping::Step::Down);
    CHECK(gradual.update({}, 3) == None);
    CHECK(gradual.update(right, 4) == None);
    CHECK(gradual.step() == Mapping::Step::Down);
    sweep = {};
    for (int value : {11000, 15500, 19999, 24000}) {
        sweep.axes[2] = value;
        CHECK(gradual.update(sweep, 5) == None);
    }
    CHECK(gradual.step() == Mapping::Step::Home);
    CHECK(gradual.update({}, 6) == None);
    CHECK(gradual.update(home, 7) == None);
    CHECK(gradual.update({}, 8) == None);
    CHECK(gradual.update(right, 9) == Right);
    CHECK(gradual.update(down, 10) == Down);
    CHECK(SDL_Init(SDL_INIT_JOYSTICK) == 0);
    {
        SDL_VirtualJoystickDesc desc{};
        desc.version = SDL_VIRTUAL_JOYSTICK_DESC_VERSION;
        desc.name = "Nintendo Switch Right Joy-Con";
        desc.naxes = 2;
        desc.nbuttons = 10;
        const int id = SDL_JoystickAttachVirtualEx(&desc);
        CHECK(id >= 0);
        auto* joystick = SDL_JoystickOpen(id);
        CHECK(joystick);
        Controller input(true);
        CHECK(input.poll(0, true) == None);
        CHECK(input.connected());
        CHECK(SDL_JoystickSetVirtualButton(joystick, 1, 1) == 0);
        CHECK(input.poll(20, true) == None);
        CHECK(input.step() == Mapping::Step::B);
        CHECK(SDL_JoystickSetVirtualButton(joystick, 1, 0) == 0);
        CHECK(input.poll(21, true) == None);
        CHECK(SDL_JoystickSetVirtualButton(joystick, 2, 1) == 0);
        CHECK(input.poll(22, true) == None);
        CHECK(SDL_JoystickSetVirtualButton(joystick, 2, 0) == 0);
        for (int axis : {0, 1}) {
            CHECK(input.poll(23, true) == None);
            CHECK(SDL_JoystickSetVirtualAxis(joystick, axis, 30000) == 0);
            CHECK(input.poll(24, true) == None);
            CHECK(SDL_JoystickSetVirtualAxis(joystick, axis, 0) == 0);
        }
        CHECK(input.poll(25, true) == None);
        CHECK(SDL_JoystickSetVirtualButton(joystick, 5, 1) == 0);
        CHECK(input.poll(26, true) == None);
        CHECK(input.step() == Mapping::Step::Ready);
        SDL_JoystickClose(joystick);
        CHECK(SDL_JoystickDetachVirtual(id) == 0);
        CHECK(input.poll(30, true) == None);
        CHECK(!input.connected());
        CHECK(input.step() == Mapping::Step::A);
        const int again = SDL_JoystickAttachVirtualEx(&desc);
        CHECK(again >= 0);
        joystick = SDL_JoystickOpen(again);
        CHECK(joystick);
        CHECK(SDL_JoystickSetVirtualButton(joystick, 5, 1) == 0);
        CHECK(input.poll(900, true) == None);
        CHECK(input.step() == Mapping::Step::Ready);
        CHECK(SDL_JoystickSetVirtualButton(joystick, 5, 0) == 0);
        CHECK(input.poll(950, true) == None);
        CHECK(SDL_JoystickSetVirtualButton(joystick, 5, 1) == 0);
        CHECK(input.poll(990, true) == Home);
        SDL_JoystickClose(joystick);
        CHECK(SDL_JoystickDetachVirtual(again) == 0);
    }
    // Model a failed startup with the joystick subsystem unavailable.
    // Recovery must leave the unrelated timer subsystem running.
    CHECK(SDL_InitSubSystem(SDL_INIT_TIMER) == 0);
    SDL_QuitSubSystem(SDL_INIT_JOYSTICK);
    CHECK(!SDL_WasInit(SDL_INIT_JOYSTICK));
    {
        Controller late;
        CHECK(late.poll(4400, false) == None);
        CHECK(!SDL_WasInit(SDL_INIT_JOYSTICK));
        CHECK(late.poll(4500, false) == None);
        CHECK(SDL_WasInit(SDL_INIT_JOYSTICK));
        CHECK(SDL_WasInit(SDL_INIT_TIMER));
    }
    SDL_Quit();
    return EXIT_SUCCESS;
}
