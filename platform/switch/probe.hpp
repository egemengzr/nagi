#pragma once

#include <istream>
#include <string>
#include <string_view>

namespace nagi::boot {
/// Recognize the single-entry Switchroot Noble layout only.
/// Never infer a boot index from a filename or a partial match.
inline bool isNoble(std::istream& input) {
    bool section = false, l4t = false, path = false, id = false;
    std::string line;
    while (std::getline(input, line)) {
        if (line.size() > 509 || line.find('\0') != std::string::npos)
            return false;
        if (!line.empty() && line.back() == '\r')
            line.pop_back();
        if (line.empty() || line.front() == '#' || line.front() == ';')
            continue;
        if (line.front() == '[') {
            if (section || line != "[L4T Ubuntu Noble]")
                return false;
            section = true;
            continue;
        }
        const auto equal = line.find('=');
        if (!section || equal == std::string::npos || equal == 0)
            return false;
        const std::string_view field(line);
        const auto key = field.substr(0, equal);
        const auto value = field.substr(equal + 1);
        if (key.find_first_of(" \t") != std::string_view::npos)
            return false;
        // Mixed launch modes can change the meaning of an otherwise valid entry.
        if (key == "payload" || key == "pkg3" || key == "fss0" ||
            key == "ofw" || key == "emmc" || key == "stock")
            return false;
        if (key == "l4t") {
            if (l4t || value != "1") return false;
            l4t = true;
        } else if (key == "boot_prefixes") {
            if (path || value != "/switchroot/ubuntu-noble/") return false;
            path = true;
        } else if (key == "id") {
            if (id || value != "SWR-NOB") return false;
            id = true;
        }
    }
    return input.eof() && !input.bad() && section && l4t && path && id;
}
} // namespace nagi::boot
