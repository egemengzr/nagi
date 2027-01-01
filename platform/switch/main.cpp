#include <switch.h>
#include <cerrno>
#include <cstdio>
#include <dirent.h>
#include <fstream>
#include "boot.hpp"
#include "probe.hpp"

namespace {
using namespace nagi::boot;

bool validLayout() {
    DIR* dir = opendir("sdmc:/bootloader/ini");
    if (!dir) return false;
    Entries entries;
    errno = 0;
    while (auto* item = readdir(dir)) entries.visit(item->d_name);
    const bool complete = errno == 0;
    if (closedir(dir) || !complete || !entries.unique()) return false;
    std::ifstream ini("sdmc:/bootloader/ini/L4T-noble.ini");
    std::ifstream kernel("sdmc:/switchroot/ubuntu-noble/uImage", std::ios::binary);
    return ini && isNoble(ini) && kernel.peek() != EOF;
}

/// No RTC or power services are opened until the user confirms on an OLED.
class Rtc {
    I2cSession bus{};
    bool power = false, i2c = false, opened = false;

    bool send(Byte reg, Byte value) {
        const Byte packet[] = {reg, value};
        return R_SUCCEEDED(i2csessionSendAuto(&bus, packet, 2, I2cTransactionOption_All));
    }

    bool update(Byte operation) {
        if (!send(0x04, operation)) return false;
        svcSleepThread(16'000'000);
        return true;
    }

public:
    ~Rtc() {
        if (opened) i2csessionClose(&bus);
        if (i2c) i2cExit();
        if (power) spsmExit();
    }

    bool open() {
        power = R_SUCCEEDED(spsmInitialize());
        i2c = power && R_SUCCEEDED(i2cInitialize());
        opened = i2c && R_SUCCEEDED(i2cOpenSession(&bus, I2cDevice_Max77620Rtc));
        return opened;
    }

    bool read(Alarms& bank) {
        if (!update(0x10)) return false; // Refresh the RTC shadow registers.
        for (unsigned i = 0; i < bank.size(); ++i) {
            const Byte reg = alarmBase + i;
            if (R_FAILED(i2csessionSendAuto(&bus, &reg, 1, I2cTransactionOption_All)) ||
                R_FAILED(i2csessionReceiveAuto(&bus, &bank[i], 1, I2cTransactionOption_All)))
                return false;
        }
        return true;
    }

    bool write(const Alarms& bank) {
        for (unsigned i = 0; i < bank.size(); ++i) {
            if (i != day1 && i != day2 && !send(alarmBase + i, bank[i])) return false;
        }
        return send(alarmBase + day1, bank[day1]) &&
               send(alarmBase + day2, bank[day2]) && update(0x01);
    }
};

const char* bootNoble() {
    if (!validLayout()) return "SD layout changed. No reboot.";
    Rtc rtc;
    if (!rtc.open()) return "Cannot open power or RTC service. No reboot.";
    // All configuration files are closed. Release this app's SD mount only.
    if (fsdevUnmountDevice("sdmc") != 0) return "SD release failed. No reboot.";
    const auto result = transition(rtc, [] { return R_SUCCEEDED(spsmShutdown(true)); });
    if (result == Outcome::Accepted) return nullptr;
    fsdevMountSdmc();
    switch (result) {
    case Outcome::Busy: return "RTC request already present. No reboot.";
    case Outcome::ReadFailed: return "RTC read failed. No reboot.";
    case Outcome::WriteFailed: return "RTC verification failed. Alarms restored.";
    case Outcome::Rejected: return "Restart refused. Alarms restored.";
    default: return "RTC restore unverified. Next restart may boot Linux.";
    }
}

bool oled() {
    if (R_FAILED(setsysInitialize())) return false;
    SetSysProductModel model{};
    const Result rc = setsysGetProductModel(&model);
    setsysExit();
    return R_SUCCEEDED(rc) && model == SetSysProductModel_Aula;
}
} // namespace

int main() {
    consoleInit(nullptr);
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    PadState pad;
    padInitializeDefault(&pad);
    std::puts("\n  NagiBoot  |  OLED  |  One-time boot\n");
    const bool supported = oled();
    bool ready = supported && validLayout();
    if (!supported) std::puts("  OLED model not confirmed. Restart disabled.");
    else if (!ready) std::puts("  Expected only L4T-noble.ini and a Noble kernel.");
    else std::puts("  L4T Ubuntu Noble (SWR-NOB)\n  Save and close any game first.\n  Hold A for 2 seconds to restart into Ubuntu.");
    std::puts("  B or + to close.");
    bool released = false;
    u64 start = 0;
    while (appletMainLoop()) {
        padUpdate(&pad);
        if (padGetButtonsDown(&pad) & (HidNpadButton_B | HidNpadButton_Plus)) break;
        const bool held = padGetButtons(&pad) & HidNpadButton_A;
        if (!held) {
            released = true;
            start = 0;
        } else if (ready && released && appletGetFocusState() == AppletFocusState_InFocus) {
            const u64 now = armGetSystemTick();
            if (!start) start = now;
            if (now - start >= 2 * armGetSystemTickFreq()) {
                ready = false;
                std::puts("\n  Checking target and requesting restart...");
                consoleUpdate(nullptr);
                const char* error = bootNoble();
                if (error) std::printf("  %s\n  B or + to close.\n", error);
                else {
                    std::puts("  Restart accepted. Waiting for Horizon...");
                    consoleUpdate(nullptr);
                    const u64 deadline = armGetSystemTick() + 10 * armGetSystemTickFreq();
                    while (armGetSystemTick() < deadline && appletMainLoop())
                        svcSleepThread(100'000'000);
                    std::puts("  Restart delayed. Next restart may boot Linux. B to close.");
                }
            }
        } else start = 0;
        consoleUpdate(nullptr);
    }
    consoleExit(nullptr);
    return 0;
}
