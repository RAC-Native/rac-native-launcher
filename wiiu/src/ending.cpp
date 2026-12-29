// wiiu/src/ending.cpp: ending.h's functions, made as RAC1's port does (rac1-native, port/wiiu, ports/wiiu/game/wiiu_exit_guard.cpp): the
// file by card_log.h, since the C library's files close before the end; the restart the system's way first, which
// waits for the program to end, then the hardware's.
#include "ending.h"

#include "card_log.h"
#include "watch.h"

#include <coreinit/launch.h>
#include <coreinit/mutex.h>
#include <coreinit/thread.h>
#include <coreinit/time.h>
#include <mocha/mocha.h>
#include <nn/ac.h>
#include <nsysnet/_socket.h>

#include <cstdint>
#include <cstdio>

extern "C" {
void __fini_wut_devoptab();
void __fini_wut_newlib();
int RemoveDevice(const char* name);
}

namespace launcher {
namespace {
constexpr int kBeat = 250;  // ms
OSTime g_from = 0;
struct Lock {  // (no destructor: used after the C++ ones have run)
    Lock() { OSInitMutex(&m); }
    void lock() { OSLockMutex(&m); }
    void unlock() { OSUnlockMutex(&m); }
    OSMutex m;
};
Watch<Lock> g_watch(kEndSeconds * 1000 / kBeat);
OSThread g_guard __attribute__((aligned(16)));
alignas(16) unsigned char g_stack[16 * 1024];

void put(const char* s, bool first = false) {
    char line[192];
    std::snprintf(line, sizeof line, "%6u ms: %s", static_cast<unsigned>(OSTicksToMilliseconds(OSGetSystemTime() - g_from)), s);
    card_log("exit.txt", line, first);
}

int guard(int, void*) {
    // (beats, not the clock: time the console did not let us run does not count)
    do OSSleepTicks(OSMillisecondsToTicks(kBeat));
    while (!g_watch.beat());
    put("NOT FINISHED: the step above did not end. The system asked for a restart");
    card_log_flush();
    OSLaunchTitlel(OS_TITLE_ID_REBOOT, 0);
    OSSleepTicks(OSSecondsToTicks(15));
    put("still here: the hardware's reset");
    card_log_flush();
    OSSleepTicks(OSSecondsToTicks(1));
    if (Mocha_InitLibrary() == MOCHA_RESULT_SUCCESS) {
        std::uint32_t reset = 1;
        std::int32_t r = 0;
        Mocha_IOSUCallSVC(0x72, &reset, 1, &r);  // (IOS_Shutdown: 0 off, 1 the hardware's reset)
        OSSleepTicks(OSSecondsToTicks(3));
    }
    put("still here: no way to restart");
    card_log_flush();
    return 0;
}
}  // namespace

namespace {
void begin(const char* s) {  // a new end, a new file
    const bool made = g_from != 0;
    g_from = OSGetSystemTime();
    if (made) return put(s, true);
    put(s, true);
    if (!OSCreateThread(&g_guard, &guard, 0, nullptr, g_stack + sizeof g_stack, sizeof g_stack, 1, OS_THREAD_ATTRIB_AFFINITY_ANY)) return put("no guard");
    OSSetThreadName(&g_guard, "launcher end");
    OSResumeThread(&g_guard);
}
bool g_told = false;  // (this end has its file)
}  // namespace

void ending_asked(const char* s) {
    if (!g_watch.asked()) return;
    g_told = true;
    begin(s);
}
void ending_refused() {
    if (!g_watch.refused()) return;
    put("refused: the launcher stays");
    g_told = false;
}
void ending_away() {
    if (g_watch.away()) put("the screens given back, the console's word to end awaited");
}
void ending_back() {
    if (g_watch.back()) put("in front again");
}
void ending_start() {
    if (!g_watch.over()) return;
    if (!g_told) begin("closed by the console");
    else put("the console's word to end");
    g_told = true;
}
void ending_step(const char* s) {
    if (g_told) put(s);
}

}  // namespace launcher

// wut's own last steps, in its order (both functions are weak there), each told
extern "C" void __fini_wut_socket() {
    launcher::ending_step("the network's connection");
    ACClose();
    ACFinalize();
    RemoveDevice("soc:");
    launcher::ending_step("the sockets' library");
    socket_lib_finish();
}
extern "C" void __fini_wut() {
    __fini_wut_socket();
    launcher::ending_step("the files' library");
    __fini_wut_devoptab();
    __fini_wut_newlib();
    launcher::ending_step("the program given back to the system");
    launcher::card_log_flush();
}
