#include "Controller.hpp"
#include <bit>
#include <cstdlib>
#include <string_view>

namespace nagi {
namespace {
constexpr int release = 10000;
constexpr int engage = 20000;

int rank(std::string_view name) {
    if (name.find("IMU") != name.npos)
        return 0;
    if (name == "Nintendo Switch Right Joy-Con" || name == "Joy-Con (R)")
        return 4;
    if (name.find("Combined Joy-Cons") != name.npos)
        return 3;
    if (name.find("Right Joy-Con") != name.npos || name.find("Joy-Con (R)") != name.npos)
        return 2;
    return 0;
}
} // namespace

Action Mapping::update(const Sample& sample, std::int64_t now) {
    const auto buttons = sample.buttons;
    int axis = -1, magnitude = 0;
    for (int i = 0; i < static_cast<int>(sample.axes.size()); ++i) {
        // Combined controllers also expose triggers resting at -32768.
        // Ignore those via baseline subtraction in Controller::poll.
        if (std::abs(sample.axes[i]) > magnitude) {
            axis = i;
            magnitude = std::abs(sample.axes[i]);
        }
    }
    if (!buttons && magnitude < release) {
        armed_ = true;
        held_ = Action::None;
        return Action::None;
    }
    if (!armed_)
        return Action::None;

    if (step_ != Step::Ready) {
        if (step_ == Step::A && std::has_single_bit(buttons)) {
            a_ = buttons;
            step_ = Step::B;
        } else if (step_ == Step::B && std::has_single_bit(buttons) && buttons != a_) {
            b_ = buttons;
            step_ = Step::Right;
        } else if (!buttons && magnitude >= engage && step_ == Step::Right) {
            x_ = axis;
            signX_ = sample.axes[axis] > 0 ? 1 : -1;
            step_ = Step::Down;
        } else if (!buttons && magnitude >= engage && step_ == Step::Down && axis != x_) {
            y_ = axis;
            signY_ = sample.axes[axis] > 0 ? 1 : -1;
            step_ = Step::Home;
        } else if (step_ == Step::Home && std::has_single_bit(buttons)
                   && buttons != a_ && buttons != b_) {
            home_ = buttons;
            step_ = Step::Ready;
        } else {
            // A slow stick crosses the release threshold before engagement.
            // Keep listening until the requested step actually advances.
            return Action::None;
        }
        armed_ = false;
        return Action::None;
    }

    if (buttons) {
        armed_ = false;
        if (buttons == home_)
            return Action::Home;
        return buttons == a_ ? Action::Select : buttons == b_ ? Action::Back : Action::None;
    }
    const int x = sample.axes[x_] * signX_, y = sample.axes[y_] * signY_;
    if (std::max(std::abs(x), std::abs(y)) < engage)
        return Action::None;
    const auto direction = std::abs(x) > std::abs(y)
        ? (x > 0 ? Action::Right : Action::Left)
        : (y > 0 ? Action::Down : Action::Up);
    if (direction == held_ && now < repeatAt_)
        return Action::None;
    repeatAt_ = now + (direction == held_ ? 150 : 400);
    held_ = direction;
    return direction;
}

bool Controller::refreshJoysticks(std::int64_t now) {
    // A desktop login can precede the seat's input permissions. Re-enumerating
    // SDL's cached list may keep returning zero even after access is granted.
    // This launcher owns the joystick subsystem. Never reset an open device,
    // SDL's other subsystems or the virtual test environment.
    if (virtualOnly_ || device_ || now < refreshAt_)
        return false;
    refreshAt_ = now + 10000;
    if (SDL_WasInit(SDL_INIT_JOYSTICK))
        SDL_QuitSubSystem(SDL_INIT_JOYSTICK);
    if (SDL_InitSubSystem(SDL_INIT_JOYSTICK) != 0) {
        SDL_LogWarn(SDL_LOG_CATEGORY_INPUT, "Nagi joystick refresh failed: %s", SDL_GetError());
        return false;
    }
    return true;
}

Action Controller::poll(std::int64_t now, bool active) {
    if (!SDL_WasInit(SDL_INIT_JOYSTICK)) {
        refreshJoysticks(now);
        return Action::None;
    }
    SDL_PumpEvents();
    SDL_JoystickUpdate();
    SDL_FlushEvents(SDL_JOYAXISMOTION, SDL_JOYDEVICEREMOVED);
    if (device_ && !SDL_JoystickGetAttached(device_.get())) {
        // Bluetooth sleep must not strand the viewer inside a kiosk.
        // Reuse only a fully calibrated matching layout, never held input.
        if (mapping_.step() == Mapping::Step::Ready) {
            mapping_.pause();
            saved_[layout_] = mapping_;
        }
        device_.reset();
        mapping_ = {};
        refreshAt_ = now + 4500;
    }
    if (!device_ && now >= scanAt_) {
        scanAt_ = now + 750;
        int best = 0;
        for (int i = 0; i < SDL_NumJoysticks(); ++i) {
            if (virtualOnly_ && !SDL_JoystickIsVirtual(i))
                continue;
            const auto* name = SDL_JoystickNameForIndex(i);
            const int score = name ? rank(name) : 0;
            if (score <= best)
                continue;
            if (auto* pad = SDL_JoystickOpen(i)) {
                device_.reset(pad);
                best = score;
            }
        }
        if (!device_ && refreshJoysticks(now)) {
            // Let SDL pump hotplug events before trying the fresh list.
            scanAt_ = now;
            return Action::None;
        }
        if (device_) {
            auto* pad = device_.get();
            char guid[33]{};
            SDL_JoystickGetGUIDString(SDL_JoystickGetGUID(pad), guid, sizeof guid);
            const char* name = SDL_JoystickName(pad);
            SDL_Log("Nagi controller connected: %s", name ? name : "unknown");
            layout_ = std::string(guid) + ":" + (name ? name : "") + ":" +
                std::to_string(SDL_JoystickNumButtons(pad)) + ":" +
                std::to_string(SDL_JoystickNumAxes(pad));
            if (auto found = saved_.find(layout_); found != saved_.end())
                mapping_ = found->second;
        }
    }
    if (!device_ || !active) {
        mapping_.pause();
        return Action::None;
    }
    Sample sample;
    auto* pad = device_.get();
    for (int i = 0; i < std::min(8, SDL_JoystickNumAxes(pad)); ++i) {
        Sint16 initial = 0;
        SDL_JoystickGetAxisInitialState(pad, i, &initial);
        const int value = SDL_JoystickGetAxis(pad, i);
        sample.axes[i] = value - (initial == -32768 ? -32768 : 0);
    }
    for (int i = 0; i < std::min(32, SDL_JoystickNumButtons(pad)); ++i)
        if (SDL_JoystickGetButton(pad, i))
            sample.buttons |= std::uint32_t{1} << i;
    return mapping_.update(sample, now);
}
} // namespace nagi
