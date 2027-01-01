#include <switch.h>
#include <cstdio>
#include <fstream>
#include "probe.hpp"

/// Inspect only the known INI. No boot configuration writes, network or reboot.
int main() {
    consoleInit(nullptr);
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    PadState pad;
    padInitializeDefault(&pad);

    constexpr auto path = "sdmc:/bootloader/ini/L4T-noble.ini";
    std::printf("\n  NagiBoot  |  Read-only check\n\n  %s\n\n", path);
    std::ifstream ini(path);
    if (!ini)
        std::puts("  Cannot open the Noble configuration.");
    else if (!nagi::boot::isNoble(ini))
        std::puts("  Unexpected or incomplete Noble configuration.");
    else
        std::puts("  Found L4T Ubuntu Noble (SWR-NOB).\n  Boot path: /switchroot/ubuntu-noble/");
    std::puts("\n  No changes made. Press B or + to close.");
    while (appletMainLoop()) {
        padUpdate(&pad);
        if (padGetButtonsDown(&pad) & (HidNpadButton_B | HidNpadButton_Plus))
            break;
        consoleUpdate(nullptr);
    }
    consoleExit(nullptr);
    return 0;
}
