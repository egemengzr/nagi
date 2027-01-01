#include "boot.hpp"
#include <iostream>

using namespace nagi::boot;

struct SimulatedRtc {
    Alarms bank{0x80, 0x91, 2, 4, 5, 6, 7, 0x88, 9, 10, 11, 12, 13, 14};
    unsigned reads = 0, writes = 0;
    unsigned failRead = 0, failWrite = 0;
    bool interference = false;

    bool read(Alarms& value) {
        if (++reads == failRead) return false;
        if (interference && reads == 2) bank[year2] ^= 1;
        value = bank;
        return true;
    }
    bool write(const Alarms& value) {
        bank = value;
        return ++writes != failWrite;
    }
};

#define REQUIRE(expr) do { if (!(expr)) { std::cerr << #expr << " failed at " << __LINE__ << '\n'; return 1; } } while (false)

int main() {
    Entries entries;
    entries.visit("._L4T-noble.ini");
    entries.visit("notes.txt");
    REQUIRE(!entries.unique());
    entries.visit("L4T-noble.ini");
    REQUIRE(entries.unique());
    entries.visit("second.INI");
    REQUIRE(!entries.unique());

    SimulatedRtc rtc;
    const auto original = rtc.bank;
    int calls = 0;
    auto restart = [&] { ++calls; return true; };
    rtc.failRead = 1;
    REQUIRE(transition(rtc, restart) == Outcome::ReadFailed);
    REQUIRE(!rtc.writes);
    rtc = {};
    rtc.bank[day2] = marker;
    REQUIRE(transition(rtc, restart) == Outcome::Busy);
    REQUIRE(!rtc.writes);

    for (int scenario = 0; scenario < 3; ++scenario) {
        rtc = {};
        if (scenario == 0) rtc.failWrite = 1;
        if (scenario == 1) rtc.failRead = 2;
        if (scenario == 2) rtc.interference = true;
        REQUIRE(transition(rtc, restart) == Outcome::WriteFailed);
        REQUIRE(rtc.bank == original);
    }
    rtc = {};
    rtc.interference = true;
    rtc.failWrite = 2;
    REQUIRE(transition(rtc, restart) == Outcome::RestoreFailed);
    REQUIRE(calls == 0);
    rtc = {};
    REQUIRE(transition(rtc, [] { return false; }) == Outcome::Rejected);
    REQUIRE(rtc.bank == original);
    rtc = {};
    REQUIRE(transition(rtc, restart) == Outcome::Accepted);
    REQUIRE(calls == 1 && rtc.reads == 2 && rtc.writes == 1);
    REQUIRE(rtc.bank[3] == 0x77 && rtc.bank[10] == 0x77);
    REQUIRE(rtc.bank[5] == 0x11 && rtc.bank[12] == 0x04);
    for (auto field : rtc.bank) REQUIRE(!(field & 0x80));
    std::cout << "One-time boot checks passed\n";
}
