#pragma once

#include <algorithm>

namespace nagi {
enum class Action { None, Left, Right, Up, Down, Select, Back, Home };

/// Move one cell without wrapping. Clamp a downward step into a short last row.
constexpr int move(int index, int count, int columns, Action action) {
    if (count <= 0 || columns <= 0 || index < 0 || index >= count)
        return index;

    switch (action) {
    case Action::Left:
        return index % columns ? index - 1 : index;
    case Action::Right:
        return (index + 1) % columns && index + 1 < count ? index + 1 : index;
    case Action::Up:
        return index >= columns ? index - columns : index;
    case Action::Down:
        if (index / columns < (count - 1) / columns)
            return std::min(index + columns, count - 1);
        return index;
    default:
        return index;
    }
}
} // namespace nagi
