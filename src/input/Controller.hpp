#pragma once

#include "navigation/Grid.hpp"
#include <SDL.h>
#include <array>
#include <cstdint>
#include <memory>
#include <string>
#include <unordered_map>

namespace nagi {
struct Sample {
    std::array<int, 8> axes{};
    std::uint32_t buttons{};
};

/// One physical device, held upright. Learn the two axes without assuming
/// that a detached Joy-Con exposes the same orientation as the paired pad.
class Mapping {
public:
    enum class Step { A, B, Right, Down, Home, Ready };

    /// Pass monotonic milliseconds. Held buttons fire once, directions repeat.
    Action update(const Sample& sample, std::int64_t now);
    Step step() const { return step_; }
    /// Require release before accepting input after a focus change.
    void pause() { armed_ = false; }

private:
    Step step_ = Step::A;
    bool armed_ = false;
    int x_ = -1, y_ = -1, signX_ = 1, signY_ = 1;
    std::uint32_t a_ = 0, b_ = 0, home_ = 0;
    Action held_ = Action::None;
    std::int64_t repeatAt_ = 0;
};

/// Poll on the SDL owner thread. Close the device before SDL_Quit.
class Controller {
public:
    /// Virtual-only mode keeps hardware input out of automated tests.
    explicit Controller(bool virtualOnly = false) : virtualOnly_(virtualOnly) {}
    Action poll(std::int64_t now, bool active);
    bool connected() const { return device_ != nullptr; }
    Mapping::Step step() const { return mapping_.step(); }
    void reset() { mapping_ = {}; saved_.clear(); }
    void pause() { mapping_.pause(); }

private:
    std::unique_ptr<SDL_Joystick, decltype(&SDL_JoystickClose)> device_{nullptr, SDL_JoystickClose};
    bool virtualOnly_;
    Mapping mapping_;
    std::unordered_map<std::string, Mapping> saved_;
    std::string layout_;
    bool refreshJoysticks(std::int64_t now);
    std::int64_t scanAt_ = 0;
    std::int64_t refreshAt_ = 4500;
};
} // namespace nagi
