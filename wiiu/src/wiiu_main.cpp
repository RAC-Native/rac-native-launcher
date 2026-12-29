// wiiu/src/wiiu_main.cpp: the launcher on a Wii U with Aroma: ps5/src/app.h's launcher with this console's screens (coreinit's OSScreen,
// written by the CPU: the television and the GamePad show the same picture), controllers, sound (AX) and way to start a program (Aroma's
// RPX loader). It is one file on the SD card, wiiu/apps/rac-native/rac-native.wuhb, with its fonts and manifests inside; what it writes is
// in rac-native/. A game that ends goes back to the Wii U Menu, not here. The log goes out on UDP 4405, as the games' does.
#include "../../ps5/src/app.h"
#include "card_log.h"
#include "ending.h"
#include "shrink.h"

#include <coreinit/cache.h>
#include <coreinit/memfrmheap.h>
#include <coreinit/memheap.h>
#include <coreinit/screen.h>
#include <coreinit/thread.h>
#include <coreinit/time.h>
#include <coreinit/userconfig.h>
#include <padscore/kpad.h>
#include <padscore/wpad.h>
#include <proc_ui/procui.h>
#include <rpxloader/rpxloader.h>
#include <sndcore2/core.h>
#include <sndcore2/voice.h>
#include <sysapp/launch.h>
#include <vpad/input.h>
#include <whb/log.h>
#include <whb/log_cafe.h>
#include <whb/log_udp.h>
#include <whb/proc.h>

#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <optional>

using namespace launcher;

namespace {
constexpr const char* kCard = "/vol/external01";  // (the SD card)

double now() { return static_cast<double>(OSTicksToMicroseconds(OSGetSystemTime())) / 1e6; }

// ---- the screens ----
// OSScreen gives each one a buffer in MEM1 that holds two pictures, the one shown and the next: 1280 x 720 dots or 1920 x 1080 for the
// television, by its mode, and 854 x 480 in rows of 896 for the GamePad. MEM1 belongs to the program in front: taken again each time it is.
class Screens {
public:
    static constexpr int kPadW = 854, kPadH = 480, kPadPitch = 896;

    void open() {
        OSScreenInit();
        tv_bytes_ = OSScreenGetBufferSizeEx(SCREEN_TV), pad_bytes_ = OSScreenGetBufferSizeEx(SCREEN_DRC);
        large_ = tv_bytes_ >= 2u * 1920 * 1080 * 4;
        take();
    }
    float scale() const { return large_ ? 1.0f : 2.0f / 3; }
    void take() {
        MEMHeapHandle heap = MEMGetBaseHeapHandle(MEM_BASE_HEAP_MEM1);
        MEMRecordStateForFrmHeap(heap, kTag);
        tv_ = static_cast<std::uint32_t*>(MEMAllocFromFrmHeapEx(heap, tv_bytes_, 0x100));
        pad_ = static_cast<std::uint32_t*>(MEMAllocFromFrmHeapEx(heap, pad_bytes_, 0x100));
        if (!ok()) return;
        std::memset(tv_, 0, tv_bytes_), std::memset(pad_, 0, pad_bytes_);
        DCFlushRange(tv_, tv_bytes_), DCFlushRange(pad_, pad_bytes_);
        OSScreenSetBufferEx(SCREEN_TV, tv_), OSScreenSetBufferEx(SCREEN_DRC, pad_);
        OSScreenEnableEx(SCREEN_TV, TRUE), OSScreenEnableEx(SCREEN_DRC, TRUE);
        stale_ = 2;
    }
    void leave() {
        MEMFreeByStateToFrmHeap(MEMGetBaseHeapHandle(MEM_BASE_HEAP_MEM1), kTag);
        tv_ = pad_ = nullptr;
    }
    bool ok() const { return tv_ != nullptr && pad_ != nullptr; }
    // Only with the screens still ours: once the console has taken them back, as it does before a program ends, OSScreen's own end waits
    // for them for ever and the console hangs (2026-12-28)
    void close() {
        if (!ok()) return;
        OSScreenShutdown();
        leave();
    }
    // The part of the picture that changed since the last call; the picture to be shown next still lacks the change before it
    void show(const Image& im, Area area) {
        if (!ok()) return;
        if (!shrink_) shrink_.emplace(im.w, im.h, kPadW, kPadH);
        const Area all = {0, 0, im.w, im.h};
        const bool ask = stale_ == 2;
        const Area both = stale_ > 0 ? all : together(area, before_);
        if (stale_ > 0) --stale_;
        before_ = area;
        std::uint32_t* const tv = next(SCREEN_TV, tv_, tv_bytes_, ask);
        show_copy(im, both, tv, im.w);
        flush(tv, im.w, both);
        std::uint32_t* const pad = next(SCREEN_DRC, pad_, pad_bytes_, ask);
        flush(pad, kPadPitch, shrink_->show(im, both, pad, kPadPitch));
        OSScreenFlipBuffersEx(SCREEN_TV);
        OSScreenFlipBuffersEx(SCREEN_DRC);
    }

private:
    static constexpr std::uint32_t kTag = 0x5241434e;  // "RACN"
    // The half of a buffer that is not shown. Which one OSScreen draws in next is asked with a dot of its own (only when the whole
    // picture is written after it); from then on each flip changes it
    std::uint32_t* next(OSScreenID screen, std::uint32_t* buffer, std::uint32_t bytes, bool ask) {
        bool& second = second_[screen == SCREEN_TV ? 0 : 1];
        if (ask) {
            constexpr std::uint32_t kMark = 0x12345600;
            buffer[0] = ~kMark;
            OSScreenPutPixelEx(screen, 0, 0, kMark);
            second = buffer[0] != kMark;
        }
        std::uint32_t* const half = second ? buffer + bytes / 8 : buffer;
        second = !second;
        return half;
    }
    static void flush(std::uint32_t* buffer, int pitch, Area a) {
        if (a.h > 0) DCFlushRange(buffer + a.y * pitch, static_cast<std::uint32_t>(a.h * pitch) * 4);
    }
    std::uint32_t *tv_ = nullptr, *pad_ = nullptr, tv_bytes_ = 0, pad_bytes_ = 0;
    bool large_ = false, second_[2] = {};
    int stale_ = 2;  // (the pictures still to be written whole)
    Area before_;
    std::optional<Shrink> shrink_;
};

// ---- the controllers ----
struct Map {
    std::uint32_t bit;
    unsigned button;
};
constexpr Map kVpad[] = {{VPAD_BUTTON_A, kCross}, {VPAD_BUTTON_B, kCircle}, {VPAD_BUTTON_Y, kSquare}, {VPAD_BUTTON_X, kTriangle}, {VPAD_BUTTON_L, kL1}, {VPAD_BUTTON_ZL, kL1}, {VPAD_BUTTON_R, kR1},
                         {VPAD_BUTTON_ZR, kR1}, {VPAD_BUTTON_PLUS, kOptions}, {VPAD_BUTTON_UP, kUp}, {VPAD_BUTTON_DOWN, kDown}, {VPAD_BUTTON_LEFT, kLeft}, {VPAD_BUTTON_RIGHT, kRight}};
constexpr Map kPro[] = {{WPAD_PRO_BUTTON_A, kCross}, {WPAD_PRO_BUTTON_B, kCircle}, {WPAD_PRO_BUTTON_Y, kSquare}, {WPAD_PRO_BUTTON_X, kTriangle}, {WPAD_PRO_TRIGGER_L, kL1}, {WPAD_PRO_TRIGGER_ZL, kL1},
                        {WPAD_PRO_TRIGGER_R, kR1}, {WPAD_PRO_TRIGGER_ZR, kR1}, {WPAD_PRO_BUTTON_PLUS, kOptions}, {WPAD_PRO_BUTTON_UP, kUp}, {WPAD_PRO_BUTTON_DOWN, kDown}, {WPAD_PRO_BUTTON_LEFT, kLeft},
                        {WPAD_PRO_BUTTON_RIGHT, kRight}};
constexpr Map kClassic[] = {{WPAD_CLASSIC_BUTTON_A, kCross}, {WPAD_CLASSIC_BUTTON_B, kCircle}, {WPAD_CLASSIC_BUTTON_Y, kSquare}, {WPAD_CLASSIC_BUTTON_X, kTriangle}, {WPAD_CLASSIC_BUTTON_L, kL1},
                            {WPAD_CLASSIC_BUTTON_ZL, kL1}, {WPAD_CLASSIC_BUTTON_R, kR1}, {WPAD_CLASSIC_BUTTON_ZR, kR1}, {WPAD_CLASSIC_BUTTON_PLUS, kOptions}, {WPAD_CLASSIC_BUTTON_UP, kUp},
                            {WPAD_CLASSIC_BUTTON_DOWN, kDown}, {WPAD_CLASSIC_BUTTON_LEFT, kLeft}, {WPAD_CLASSIC_BUTTON_RIGHT, kRight}};
// (a Wii Remote, held upright)
constexpr Map kRemote[] = {{WPAD_BUTTON_A, kCross}, {WPAD_BUTTON_B, kCircle}, {WPAD_BUTTON_1, kSquare}, {WPAD_BUTTON_2, kTriangle}, {WPAD_BUTTON_PLUS, kOptions}, {WPAD_BUTTON_UP, kUp},
                           {WPAD_BUTTON_DOWN, kDown}, {WPAD_BUTTON_LEFT, kLeft}, {WPAD_BUTTON_RIGHT, kRight}};

class Pads {
public:
    void open() {
        KPADInit();
        WPADEnableURCC(TRUE);  // (the Pro Controller)
        forget();
    }
    void forget() {  // (what is held now is not a press)
        for (unsigned& h : held_) h = ~0u;
    }
    // The buttons pressed since the last call, on any controller: every sample is looked at, so a press shorter than a picture counts.
    // A direction held repeats
    unsigned pressed(float dt) {
        unsigned out = 0;
        static VPADStatus v[16];
        VPADReadError ve = VPAD_READ_SUCCESS;
        const int nv = static_cast<int>(VPADRead(VPAD_CHAN_0, v, 16, &ve));
        if (ve == VPAD_READ_SUCCESS)
            for (int i = std::min(nv, 16); i-- > 0;) out |= sample(0, of(kVpad, v[i].hold) | stick(v[i].leftStick.x, v[i].leftStick.y));  // (the newest is the first)
        else if (ve != VPAD_READ_NO_SAMPLES) held_[0] = ~0u;
        for (int c = 0; c < 4; ++c) {
            static KPADStatus k[16];
            KPADError ke = KPAD_ERROR_OK;
            const int nk = static_cast<int>(KPADReadEx(static_cast<KPADChan>(c), k, 16, &ke));
            if (ke != KPAD_ERROR_OK) {
                if (ke != KPAD_ERROR_NO_SAMPLES) held_[c + 1] = ~0u;
                continue;
            }
            for (int i = std::min(nk, 16); i-- > 0;) {
                const KPADStatus& s = k[i];
                unsigned b;
                if (s.extensionType == WPAD_EXT_PRO_CONTROLLER) b = of(kPro, s.pro.hold) | stick(s.pro.leftStick.x, s.pro.leftStick.y);
                else if (s.extensionType == WPAD_EXT_CLASSIC || s.extensionType == WPAD_EXT_MPLUS_CLASSIC) b = of(kClassic, s.classic.hold) | stick(s.classic.leftStick.x, s.classic.leftStick.y);
                else b = of(kRemote, s.hold);
                out |= sample(c + 1, b);
            }
        }
        unsigned ways = 0;
        for (const unsigned h : held_)
            if (h != ~0u) ways |= h & (kUp | kDown | kLeft | kRight);
        if (ways != 0 && ways == ways_) {
            if ((repeat_ -= dt) <= 0) out |= ways, repeat_ = 0.09f;
        } else {
            repeat_ = 0.42f;
        }
        ways_ = ways;
        return out;
    }

private:
    template <std::size_t N>
    static unsigned of(const Map (&map)[N], std::uint32_t hold) {
        unsigned b = 0;
        for (const Map& m : map)
            if ((hold & m.bit) != 0) b |= m.button;
        return b;
    }
    static unsigned stick(float x, float y) {  // (one way at a time)
        if (std::max(std::fabs(x), std::fabs(y)) < 0.6f) return 0;
        return std::fabs(x) > std::fabs(y) ? (x > 0 ? kRight : kLeft) : (y > 0 ? kUp : kDown);
    }
    unsigned sample(int pad, unsigned b) {
        const unsigned was = held_[pad];
        held_[pad] = b;
        return b & ~was;
    }
    unsigned held_[5] = {}, ways_ = 0;
    float repeat_ = 0;
};

// ---- the sound ----
// Two AX voices, left and right, play a ring that a thread of its own on core 2 keeps a little ahead of them
class Speaker {
public:
    explicit Speaker(Sound& s) : sound_(s) {}
    void open() {
        AXInitParams p{};
        p.renderer = AX_INIT_RENDERER_48KHZ;
        p.pipeline = AX_INIT_PIPELINE_SINGLE;
        AXInitWithParams(&p);
        open_ = true;
        for (int c = 0; c < 2; ++c) {
            ring_[c] = static_cast<std::int16_t*>(std::aligned_alloc(0x40, kRing * 2));
            voice_[c] = AXAcquireVoice(31, nullptr, nullptr);
            if (ring_[c] == nullptr || voice_[c] == nullptr) return WHBLogPrintf("rac-native: no sound"), void();
            std::memset(ring_[c], 0, kRing * 2);
            DCFlushRange(ring_[c], kRing * 2);
        }
        for (int c = 0; c < 2; ++c) {
            AXVoice* const v = voice_[c];
            AXVoiceBegin(v);
            AXSetVoiceType(v, AX_VOICE_TYPE_UNKNOWN);
            AXVoiceVeData ve{0x8000, 0};
            AXSetVoiceVe(v, &ve);
            AXVoiceDeviceMixData mix[6] = {};
            mix[c].bus[0].volume = 0x8000;
            AXSetVoiceDeviceMix(v, AX_DEVICE_TYPE_TV, 0, mix);
            AXSetVoiceDeviceMix(v, AX_DEVICE_TYPE_DRC, 0, mix);
            AXSetVoiceSrcType(v, AX_VOICE_SRC_TYPE_NONE);
            AXSetVoiceSrcRatio(v, 1.0f);
            AXVoiceOffsets o{};
            o.dataType = AX_VOICE_FORMAT_LPCM16;
            o.loopingEnabled = AX_VOICE_LOOP_ENABLED;
            o.endOffset = kRing - 1;
            o.data = ring_[c];
            AXSetVoiceOffsets(v, &o);
            AXVoiceEnd(v);
        }
        for (AXVoice* v : voice_) AXSetVoiceState(v, AX_VOICE_STATE_PLAYING);
        run_ = true;
        if (OSCreateThread(&thread_, &main, 1, this, stack_ + sizeof stack_, sizeof stack_, 12, OS_THREAD_ATTRIB_AFFINITY_CPU2)) {
            OSSetThreadName(&thread_, "launcher sound");
            OSResumeThread(&thread_);
            made_ = true;
        }
    }
    void hush(bool on) { hush_ = on; }  // (behind the HOME menu)
    void close() {  // (while the program is still in front, when it can be: as a game starts, as the launcher is left)
        if (!open_) return;
        open_ = false;
        run_ = false;
        if (made_) OSJoinThread(&thread_, nullptr);
        for (AXVoice*& v : voice_)
            if (v != nullptr) AXSetVoiceState(v, AX_VOICE_STATE_STOPPED), AXFreeVoice(v), v = nullptr;
        AXQuit();
        for (std::int16_t*& r : ring_) std::free(r), r = nullptr;
    }

private:
    static constexpr std::uint32_t kRing = 24000, kPart = 480, kAhead = 4800;  // (samples: half a second, ten milliseconds, a tenth of a second)
    static int main(int, void* self) { return static_cast<Speaker*>(self)->fill(); }
    int fill() {
        std::uint32_t at = kAhead;
        std::int16_t part[kPart * 2];
        double busy = 0;
        int parts = 0;
        while (run_) {
            AXVoiceOffsets o{};
            AXGetVoiceOffsets(voice_[0], &o);
            const std::uint32_t play = o.currentOffset % kRing;
            std::uint32_t ahead = (at + kRing - play) % kRing;
            if (ahead > kRing / 2) at = (play / kPart + 3) * kPart % kRing, ahead = (at + kRing - play) % kRing;  // (the voices ran past it)
            if (ahead > kAhead) {
                OSSleepTicks(OSMillisecondsToTicks(4));
                continue;
            }
            const double t = now();
            if (hush_) std::memset(part, 0, sizeof part);
            else sound_.render(part, kPart);
            busy += now() - t;
            for (int c = 0; c < 2; ++c) {
                for (std::uint32_t i = 0; i < kPart; ++i) ring_[c][at + i] = part[2 * i + static_cast<std::uint32_t>(c)];
                DCFlushRange(ring_[c] + at, kPart * 2);
            }
            at = (at + kPart) % kRing;
            if (++parts == 1000) WHBLogPrintf("rac-native: the sound takes %.1f%% of a core", busy * 10), parts = 0, busy = 0;
        }
        return 0;
    }
    Sound& sound_;
    std::int16_t* ring_[2] = {};
    AXVoice* voice_[2] = {};
    OSThread thread_;
    alignas(16) unsigned char stack_[128 * 1024];
    std::atomic<bool> run_{false}, hush_{false};
    bool open_ = false, made_ = false;
};

// ---- the console ----
int console_language() {  // (among kLanguages; the ones the launcher has not: English)
    std::uint32_t v = 1;
    const UCHandle h = UCOpen();
    if (h >= 0) {
        UCSysConfig c{};
        std::strcpy(c.name, "cafe.language");
        c.dataType = UC_DATATYPE_UNSIGNED_INT;
        c.dataSize = sizeof v;
        c.data = &v;
        if (UCReadSysConfig(h, 1, &c) != UC_ERROR_OK) v = 1;
        UCClose(h);
    }
    switch (v) {
        case 2: return 2;  // French
        case 3: return 4;  // German
        case 4: return 0;  // Italian
        case 5: return 3;  // Spanish
        default: return 1;
    }
}

OSCalendarTime date() {
    OSCalendarTime c{};
    OSTicksToCalendarTime(OSGetTime(), &c);
    return c;
}
std::string clock_now() {
    const OSCalendarTime c = date();
    char s[32];
    return std::snprintf(s, sizeof s, "%02d:%02d", static_cast<int>(c.tm_hour), static_cast<int>(c.tm_min)), s;
}
std::string stamp_now() {
    const OSCalendarTime c = date();
    char s[80];
    std::snprintf(s, sizeof s, "%04d%02d%02d-%02d%02d%02d", static_cast<int>(c.tm_year), static_cast<int>(c.tm_mon) + 1, static_cast<int>(c.tm_mday), static_cast<int>(c.tm_hour), static_cast<int>(c.tm_min),
                  static_cast<int>(c.tm_sec));
    return s;
}

Screens g_screens;
Pads g_pads;
Sound g_sound;
Speaker g_speaker(g_sound);

std::uint32_t on_leave(void*) { return g_speaker.hush(true), g_screens.leave(), ending_away(), 0u; }
std::uint32_t on_back(void*) { return ending_back(), g_screens.take(), g_pads.forget(), g_speaker.hush(false), 0u; }
std::uint32_t on_end(void*) { return ending_start(), 0u; }  // (before ProcUI's own end, which WHBProcIsRunning does)
}  // namespace

int main() {
    start_step("main");
    WHBProcInit();
    start_step("ProcUI");
    WHBLogCafeInit();
    WHBLogUdpInit();
    WHBLogPrintf("rac-native: the launcher %s", LAUNCHER_VERSION);
    if (const std::string end = read_file(std::string(kCard) + "/rac-native/exit.txt", 4096); end.find("NOT FINISHED") != std::string::npos) WHBLogPrintf("rac-native: the last end hung:\n%s", end.c_str());
    g_screens.open();
    start_step("the screens");
    ProcUIRegisterCallback(PROCUI_CALLBACK_RELEASE, &on_leave, nullptr, 100);
    ProcUIRegisterCallback(PROCUI_CALLBACK_ACQUIRE, &on_back, nullptr, 100);
    ProcUIRegisterCallback(PROCUI_CALLBACK_EXIT, &on_end, nullptr, 100);
    g_pads.open();
    // (in the .wuhb; beside the program when it is started as a plain .rpx, README.md)
    const std::string shipped = read_file("/vol/content/games/rac1.json", 1).empty() ? std::string(kCard) + "/wiiu/apps/rac-native-rpx/content" : "/vol/content";
    start_step(shipped.c_str());
    g_sound.music(read_file(shipped + "/music.mp3"));

    bool leaving = false;
    Host host;
    host.console = kWiiU;
    host.root = kCard;
    host.shipped = shipped;
    host.scale = g_screens.scale();
    host.version = LAUNCHER_VERSION;
    host.language = console_language();
    host.sound = [](Sfx s) {
        if (s == Sfx::kLaunch) g_sound.game(true);
        g_sound.play(s);
    };
    host.hush = [] { g_sound.stop(); };
    host.volumes = [](int effects, int music) { g_sound.volumes(effects, music); };
    host.clock = &clock_now;
    host.stamp = &stamp_now;
    host.start = [](const std::string& program, const std::vector<std::string>&) {
        const char* const path = program.c_str() + 1;  // (from the card's root)
        WHBLogPrintf("rac-native: starting %s", path);
        ending_asked("a game asked for");
        int r = RPXLoader_InitLibrary();
        if (r == RPX_LOADER_RESULT_SUCCESS) r = RPXLoader_LaunchHomebrew(path);
        if (r == RPX_LOADER_RESULT_SUCCESS) {
            WHBLogPrintf("rac-native: on its way");
            ending_step("the game accepted; the sound");
            g_speaker.close();
            ending_step("the console's word awaited");
            return Host::kStarted;
        }
        ending_refused();
        WHBLogPrintf("rac-native: the RPX loader refused it (%d)", r);
        g_sound.game(false);
        return r;
    };
    host.quit = [&leaving] {
        leaving = true;
        WHBLogPrintf("rac-native: leaving");
        ending_asked("the Wii U Menu asked for; the sound");
        g_speaker.close();
        ending_step("the menu's start");
        SYSLaunchMenu();
        ending_step("the console's word awaited");
    };
    const double t0 = now();
    auto app = std::make_unique<App>(std::move(host), std::vector<std::string>{});
    WHBLogPrintf("rac-native: ready in %.2f s, the picture %s", now() - t0, g_screens.scale() == 1 ? "1920 x 1080" : "1280 x 720");
    start_step("the launcher");
    g_speaker.open();  // (the volumes known)
    start_step("the sound");
    bool seen = false;

    double last = now(), drawn = 0, whole = 0, turning = 0, showing = 0;
    int wholes = 0, turns = 0;
    while (WHBProcIsRunning()) {
        const double t = now();
        const float dt = static_cast<float>(std::min(0.1, t - last));
        last = t;
        const unsigned b = g_pads.pressed(dt);
        if (!leaving) app->update(b, dt);
        // (the planet turns 30 times a second at most: the processor is left alone otherwise)
        if (leaving || !g_screens.ok() || (!app->changed() && t - drawn < 0.033)) {
            OSSleepTicks(OSMillisecondsToTicks(4));
            continue;
        }
        const bool all = app->changed();
        Area area;
        const Image& im = app->draw_changes(area);
        const double made = now() - t;
        drawn = t;
        const double t1 = now();
        if (area.w > 0) g_screens.show(im, area);
        else OSSleepTicks(OSMillisecondsToTicks(4));
        showing += now() - t1;
        if (!seen) seen = true, start_step("the first picture shown: started");
        (all ? whole : turning) += made, ++(all ? wholes : turns);
        if (wholes + turns == 600) {
            WHBLogPrintf("rac-native: a whole picture %.1f ms (%d), the planet %.1f ms (%d), put on the screens %.1f ms", wholes > 0 ? whole * 1000 / wholes : 0, wholes, turns > 0 ? turning * 1000 / turns : 0, turns, showing * 1000 / (wholes + turns));
            whole = turning = showing = 0, wholes = turns = 0;
        }
    }
    // (WHBProcIsRunning is not asked again: after its "no" it would wait for a message that never comes)
    ending_start();
    const auto step = [](const char* s) {
        WHBLogPrintf("rac-native: end: %s", s);
        ending_step(s);
    };
    step("the sound");
    g_speaker.close();
    step("the launcher");
    app.reset();
    step(g_screens.ok() ? "the screens" : "the screens (already the console's)");
    g_screens.close();
    step("the log");
    WHBLogUdpDeinit();
    WHBLogCafeDeinit();
    ending_step("ProcUI");
    WHBProcShutdown();
    ending_step("the C library");
    return 0;
}
