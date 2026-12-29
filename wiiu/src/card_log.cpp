// wiiu/src/card_log.cpp: card_log.h's functions, and the program's first code
#include "card_log.h"

#include <coreinit/debug.h>
#include <coreinit/filesystem_fsa.h>
#include <coreinit/mutex.h>
#include <coreinit/time.h>

#include <algorithm>
#include <cstdint>
#include <cstdio>

extern "C" {
void __init_wut_newlib();
int __init_wut_devoptab();
void __init_wut_socket();
}

namespace launcher {
namespace {
constexpr const char *kCard = "/vol/external01", *kFolder = "/vol/external01/rac-native";
constexpr std::uint32_t kStartMost = 32 * 1024;  // (start.txt begins again past this)
FSAClientHandle g_client = -1;
OSMutex g_lock;
OSTime g_from = 0;
}  // namespace

void card_log_open() {
    g_from = OSGetSystemTime();
    OSInitMutex(&g_lock);
    FSAInit();
    g_client = FSAAddClient(nullptr);
    if (g_client <= 0) return;
    FSAMount(g_client, "/dev/sdcard01", kCard, FSA_MOUNT_FLAG_LOCAL_MOUNT, nullptr, 0);  // (as wut does a moment later: one already there is no fault)
    FSAMakeDir(g_client, kFolder, static_cast<FSMode>(0x666));
}
void card_log(const char* file, const char* s, bool fresh) {
    OSReport("rac-native: %s: %s\n", file, s);
    if (g_client <= 0) return;
    alignas(64) static char line[256];
    char path[96];
    std::snprintf(path, sizeof path, "%s/%s", kFolder, file);
    OSLockMutex(&g_lock);
    const int n = std::snprintf(line, sizeof line, "%s\n", s);
    FSAFileHandle f = 0;
    if (n > 0 && FSAOpenFileEx(g_client, path, fresh ? "w" : "a", static_cast<FSMode>(0x666), static_cast<FSOpenFileFlags>(0), 0, &f) == FS_ERROR_OK) {
        FSAWriteFile(g_client, line, 1, static_cast<std::uint32_t>(std::min<int>(n, sizeof line - 1)), f, 0);
        FSACloseFile(g_client, f);
    }
    OSUnlockMutex(&g_lock);
}
void card_log_flush() {
    if (g_client > 0) FSAFlushVolume(g_client, kCard);
}
void start_step(const char* s) {
    char line[160];
    std::snprintf(line, sizeof line, "%6u ms: %s", static_cast<unsigned>(OSTicksToMilliseconds(OSGetSystemTime() - g_from)), s);
    card_log("start.txt", line);
    card_log_flush();
}

namespace {
void first() {
    card_log_open();
    OSCalendarTime c{};
    OSTicksToCalendarTime(OSGetTime(), &c);
    char line[96];
    std::snprintf(line, sizeof line, "---- %04d-%02d-%02d %02d:%02d:%02d, the launcher " LAUNCHER_VERSION, static_cast<int>(c.tm_year), static_cast<int>(c.tm_mon) + 1, static_cast<int>(c.tm_mday),
                  static_cast<int>(c.tm_hour), static_cast<int>(c.tm_min), static_cast<int>(c.tm_sec));
    alignas(64) static FSStat st{};
    char path[96];
    std::snprintf(path, sizeof path, "%s/start.txt", kFolder);
    const bool full = g_client > 0 && FSAGetStat(g_client, path, &st) == FS_ERROR_OK && st.size > kStartMost;
    card_log("start.txt", line, full);
    start_step("the program's first code");
}
}  // namespace
}  // namespace launcher

// wut's own first steps, in its order (the function is weak there): what the system calls first in the program, but for the heaps
extern "C" void __init_wut() {
    launcher::first();
    __init_wut_newlib();
    __init_wut_devoptab();
    launcher::start_step("the files' library");
    __init_wut_socket();
    launcher::start_step("the network's");
}
