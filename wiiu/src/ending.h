#pragma once
// wiiu/src/ending.h: the program's end, told step by step in rac-native/exit.txt on the SD card (the network's log is closed by then), and
// watched: an end that takes longer than kEndSeconds restarts the console, instead of a black screen until someone pulls the plug.

namespace launcher {

inline constexpr int kEndSeconds = 25;
void ending_start();              // the launcher's own work is over: from here on it is watched
void ending_step(const char* s);  // what comes next (nothing before ending_start)

}  // namespace launcher
