#pragma once
// wiiu/src/card_log.h: lines written at once to a file of rac-native/ on the SD card, through a client of the system's own: it works before
// the C library has files and after it has closed them. From any thread. start.txt: the program's first steps, start after start.

namespace launcher {

void card_log_open();  // (once, before the others: the program's very first code, card_log.cpp's __init_wut)
void card_log(const char* file, const char* line, bool fresh = false);
void card_log_flush();
void start_step(const char* s);  // a line of start.txt

}  // namespace launcher
