#include "probe.hpp"
#include <fstream>
#include <iostream>
#include <sstream>

int main(int argc, char** argv) {
    const std::string valid = "[L4T Ubuntu Noble]\nl4t=1\nid=SWR-NOB\n"
                              "boot_prefixes=/switchroot/ubuntu-noble/\n";
    auto match = [](const std::string& data) {
        std::istringstream input(data);
        return nagi::boot::isNoble(input);
    };
    if (!match(valid) || !match("; comment\r\n" + valid + "icon=logo.bmp\r\n")
        || match("") || match(valid + "id=SWR-NOB\n") || match(valid + "[extra]\n")
        || match(valid.substr(valid.find("l4t="))) || match(valid + "l4t=0")
        || match(valid.substr(0, valid.find("boot_prefixes")))
        || match(valid + "boot_prefixes=/elsewhere/") || match(valid + "id =foo")
        || match(valid + "payload=other.bin") || match(valid + "emmc=1")
        || match(valid + std::string(1, '\0')))
        return 1;
    if (argc == 2) {
        std::ifstream input(argv[1]);
        if (!nagi::boot::isNoble(input)) return 2;
    }
    std::cout << "Noble configuration checks passed\n";
}
