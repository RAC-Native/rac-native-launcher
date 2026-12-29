#pragma once
// ps5/src/texts.h: the launcher's texts in the desktop launcher's five languages. {0} is replaced by the value given.
// T, its table and the colours are in shared.h, which tools/shared.py makes for each build from the desktop launcher's own files.
#include <cstddef>
#include <string>

#include "shared.h"

namespace launcher {

inline std::string text(T t, int language, const std::string& value = {}) {
    std::string s = kTexts[static_cast<std::size_t>(t)][language];
    if (const std::size_t at = s.find("{0}"); at != std::string::npos) s.replace(at, 3, value);
    return s;
}

}  // namespace launcher
