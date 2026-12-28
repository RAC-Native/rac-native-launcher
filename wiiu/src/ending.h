#pragma once
// wiiu/src/ending.h: the program's end, told step by step in rac-native/exit.txt on the SD card (the network's log is closed by then), and
// watched: an end that takes longer than kEndSeconds restarts the console, instead of a black screen until someone pulls the plug.

namespace launcher {

inline constexpr int kEndSeconds = 25;
// (called from the main thread; what is counted, and what is not: watch.h)
void ending_asked(const char* s);  // the launcher is about to leave, or a game to start: watched from here on, since the console may never answer
void ending_refused();             // the game did not start: the launcher stays
void ending_away();                // the screens given back to the console
void ending_back();                // in front again
void ending_start();               // the console told the program to end
void ending_step(const char* s);   // what comes next (nothing before one of the above)

}  // namespace launcher
