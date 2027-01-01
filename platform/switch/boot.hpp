#pragma once

#include <array>
#include <cstdint>
#include <string_view>

namespace nagi::boot {
/// Hekate 6.5.3 skips dot files, including macOS AppleDouble metadata.
/// Restrict the first hardware trial to one unambiguous INI, in slot one.
struct Entries {
    unsigned count = 0;
    bool noble = false;

    void visit(std::string_view name) {
        if (name.empty() || name.front() == '.' || name.size() < 4) return;
        const auto suffix = name.substr(name.size() - 4);
        if (suffix[0] != '.' || (suffix[1] | 32) != 'i' ||
            (suffix[2] | 32) != 'n' || (suffix[3] | 32) != 'i') return;
        ++count;
        noble |= name == "L4T-noble.ini";
    }
    bool unique() const { return count == 1 && noble; }
};

using Byte = std::uint8_t;
using Alarms = std::array<Byte, 14>;
constexpr Byte marker = 0x77;
constexpr Byte alarmBase = 0x0e;
constexpr unsigned day1 = 3, year1 = 5, day2 = 10, year2 = 12;

// Wire format consumed by hekate v6.5.3, bdk/rtc/max77620-rtc.h.
// SELF (bits 0..3), first choice (4..7), INI directory (8), no UMS.
constexpr unsigned request = 1u | (1u << 4) | (1u << 8);
constexpr Byte low = request & 63, high = (request >> 6) & 63;

enum class Outcome { Accepted, ReadFailed, Busy, WriteFailed, Rejected, RestoreFailed };

/// Keep the clock and power controller out of the write set. Snapshot both
/// alarm banks, disable their comparators, then publish both markers last.
/// A failed shutdown must not silently leave a request for a future reboot.
template<class Clock, class Restart>
Outcome transition(Clock& clock, Restart restart) {
    Alarms before{};
    if (!clock.read(before)) return Outcome::ReadFailed;
    if (before[day1] == marker || before[day2] == marker) return Outcome::Busy;

    Alarms target = before;
    for (auto& field : target) field &= 0x7f;
    target[year1] = low;
    target[year2] = high;
    target[day1] = target[day2] = marker;

    Alarms actual{};
    bool verified = clock.write(target) && clock.read(actual) && actual == target;
    if (verified && restart()) return Outcome::Accepted;

    if (!clock.write(before) || !clock.read(actual) || actual != before)
        return Outcome::RestoreFailed;
    return verified ? Outcome::Rejected : Outcome::WriteFailed;
}
} // namespace nagi::boot
