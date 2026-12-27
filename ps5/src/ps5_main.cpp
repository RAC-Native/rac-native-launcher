// ps5/src/ps5_main.cpp: the launcher as the PS5 app's eboot.bin: VideoOut's two pictures drawn by the CPU, the pad, and the app
// replaced by a game's program (an app may not start another, but it may become another program of its own folder:
// sceSystemServiceLoadExec), which comes back here the same way. The log is /app0/data/launcher/launcher.txt.
#include "app.h"

#include <emmintrin.h>
#include <fcntl.h>
#include <signal.h>
#include <sys/stat.h>
#include <unistd.h>

#include <chrono>
#include <cstdarg>
#include <cstdio>
#include <cstring>
#include <atomic>
#include <ctime>
#include <thread>

extern "C" {
std::size_t sceKernelGetDirectMemorySize(void);
int sceKernelAllocateDirectMemory(std::int64_t from, std::int64_t to, std::size_t size, std::size_t align, int type, std::int64_t* at);
int sceKernelMapDirectMemory(void** address, std::size_t size, int protection, int flags, std::int64_t at, std::size_t align);
int sceVideoOutOpen(std::int32_t user, std::int32_t bus, std::int32_t index, const void* param);
int sceVideoOutClose(std::int32_t handle);
int sceVideoOutSetFlipRate(std::int32_t handle, std::int32_t rate);
void sceVideoOutSetBufferAttribute2(void* attribute, std::uint64_t format, std::uint32_t tiling, std::uint32_t w, std::uint32_t h, std::uint64_t option,
                                    std::uint32_t dcc, std::uint64_t dcc_clear);
int sceVideoOutRegisterBuffers2(std::int32_t handle, std::int32_t set, std::int32_t first, void* buffers, std::int32_t count, void* attribute, std::int32_t category,
                                void* option);
int sceVideoOutSubmitFlip(std::int32_t handle, std::int32_t index, std::uint32_t mode, std::int64_t arg);
int sceVideoOutWaitVblank(std::int32_t handle);
int sceAudioOutInit(void);
int sceAudioOutOpen(int user, int type, int index, unsigned frames, unsigned rate, unsigned format);
int sceAudioOutOutput(int handle, const void* samples);
int sceAudioOutSetVolume(int handle, int channels, const int* volumes);
int sceAudioOutClose(int handle);
int sceUserServiceInitialize(const int* priority);
int sceUserServiceGetInitialUser(int* user);
int sceUserServiceGetForegroundUser(int* user);
int scePadInit(void);
int scePadOpen(int user, int type, int index, const void* param);
int scePadGetHandle(int user, int type, int index);
int scePadClose(int handle);
int scePadReadState(int handle, void* data);
int sceSystemServiceHideSplashScreen(void);
int sceSystemServiceParamGetInt(int id, int* value);
int sceSystemServiceLoadExec(const char* path, const char* const* argv);
}

namespace {
using namespace launcher;
constexpr const char* kRoot = "/app0";
int g_log = STDERR_FILENO;

void say(const char* format, ...) {
    char s[600];
    va_list v;
    va_start(v, format);
    const int n = std::vsnprintf(s, sizeof s - 1, format, v);
    va_end(v);
    const std::size_t k = static_cast<std::size_t>(n < 0 ? 0 : n > 598 ? 598 : n);
    s[k] = '\n';
    (void)!write(g_log, s, k + 1);
}
void on_signal(int sig) {
    static const char kText[] = "STOPPED by signal ";
    const char n[3] = {static_cast<char>('0' + sig / 10 % 10), static_cast<char>('0' + sig % 10), '\n'};
    (void)!write(g_log, kText, sizeof kText - 1);
    (void)!write(g_log, n, 3);
    fsync(g_log);
    signal(sig, SIG_DFL);
    raise(sig);
}

// ---- the picture ----
constexpr int kW = Canvas::kW, kH = Canvas::kH, kTile = 128;
constexpr std::size_t kFrame = 0x1000000, kAlign = 0x200000;

class Screen {
public:
    bool open() {
        if (memory_ == nullptr) {
            std::int64_t at = 0;
            void* p = nullptr;
            // (type 3: write-combined, which the display reads without a flush of the caches)
            int r = sceKernelAllocateDirectMemory(0, static_cast<std::int64_t>(sceKernelGetDirectMemorySize()), 2 * kFrame, kAlign, 3, &at);
            if (r >= 0) r = sceKernelMapDirectMemory(&p, 2 * kFrame, 0x33, 0, at, kAlign);
            if (r < 0) return say("the pictures' memory: 0x%08x", static_cast<unsigned>(r)), false;
            memory_ = static_cast<std::uint8_t*>(p);
            for (std::uint32_t y = 0; y < kTile; ++y) in_y_[y] = ((y << 4) & 0x70) ^ ((y << 5) & 0xf00) ^ ((y << 9) & 0x1000) ^ ((y << 8) & 0x4000);
            for (std::uint32_t x = 0; x < kTile; ++x)
                in_x_[x] = ((x << 2) & 0xc) ^ ((x << 5) & 0x380) ^ ((x << 4) & 0x400) ^ ((x << 6) & 0x800) ^ ((x << 9) & 0xa000);
            for (auto& s : shown_) s.assign(static_cast<std::size_t>(kW) * kH, 0);
        }
        video_ = sceVideoOutOpen(0xff, 0, 0, nullptr);
        if (video_ < 0) return say("sceVideoOutOpen: 0x%08x", static_cast<unsigned>(video_)), false;
        for (int i = 0; i < 2; ++i) {
            std::memset(memory_ + static_cast<std::size_t>(i) * kFrame, 0, kFrame);
            std::fill(shown_[i].begin(), shown_[i].end(), 0u);
        }
        struct Buffer {
            void *data, *metadata, *reserved[2];
        } buffers[2] = {{memory_, nullptr, {}}, {memory_ + kFrame, nullptr, {}}};
        alignas(16) std::uint8_t attribute[128] = {};
        sceVideoOutSetFlipRate(video_, 0);
        sceVideoOutSetBufferAttribute2(attribute, UINT64_C(0x8000000022000000), 0, kW, kH, 0, 0, 0);
        const int r = sceVideoOutRegisterBuffers2(video_, 0, 0, buffers, 2, attribute, 0, nullptr);
        if (r < 0) return say("sceVideoOutRegisterBuffers2: 0x%08x", static_cast<unsigned>(r)), false;
        next_ = 0;
        return true;
    }
    void close() {
        if (video_ >= 0) sceVideoOutClose(video_);
        video_ = -1;
    }
    // Shown at the next vertical blank, which is waited for (the picture before is then free)
    void show(const Image& im) {
        std::uint32_t* const old = shown_[next_].data();
        std::uint8_t* const out = memory_ + static_cast<std::size_t>(next_) * kFrame;
        const std::uint32_t* const now = im.px.data();
        for (int ty = 0; ty < kH; ty += kTile)
            for (int tx = 0; tx < kW; tx += kTile) {
                const int rows = std::min(kTile, kH - ty);
                std::uint8_t* const block = out + (static_cast<std::size_t>(ty / kTile) * (kW / kTile) + static_cast<std::size_t>(tx / kTile)) * 0x10000;
                for (int y = 0; y < rows; y += 8) {  // (only what changed: the memory is slow to write)
                    const int more = std::min(8, rows - y);
                    bool same = true;
                    for (int k = 0; k < more && same; ++k) {
                        const std::size_t at = static_cast<std::size_t>(ty + y + k) * kW + static_cast<std::size_t>(tx);
                        same = std::memcmp(now + at, old + at, kTile * 4) == 0;
                    }
                    if (same) continue;
                    for (int k = 0; k < more; ++k) {
                        const std::size_t at = static_cast<std::size_t>(ty + y + k) * kW + static_cast<std::size_t>(tx);
                        std::memcpy(old + at, now + at, kTile * 4);
                        const std::uint32_t row = in_y_[y + k];
                        for (int x = 0; x < kTile; x += 4)  // (four pixels lie together)
                            _mm_stream_si128(reinterpret_cast<__m128i*>(block + (row ^ in_x_[x])), _mm_loadu_si128(reinterpret_cast<const __m128i*>(now + at + x)));
                    }
                }
            }
        _mm_sfence();
        const int r = sceVideoOutSubmitFlip(video_, next_, 1, ++count_);
        if (r < 0 && !told_) told_ = true, say("sceVideoOutSubmitFlip: 0x%08x", static_cast<unsigned>(r));
        sceVideoOutWaitVblank(video_);
        next_ ^= 1;
    }

private:
    std::uint8_t* memory_ = nullptr;
    std::vector<std::uint32_t> shown_[2];
    std::uint32_t in_x_[kTile] = {}, in_y_[kTile] = {};
    std::int64_t count_ = 0;
    int video_ = -1, next_ = 0;
    bool told_ = false;
};

// ---- the pad ----
class Pad {
public:
    void open() {
        int user = -1;
        if (sceUserServiceGetInitialUser(&user) < 0 || user < 0) sceUserServiceGetForegroundUser(&user);
        pad_ = scePadOpen(user, 0, 0, nullptr);
        if (pad_ < 0) pad_ = scePadGetHandle(user, 0, 0);  // (open already)
        say("user 0x%x, pad 0x%x", static_cast<unsigned>(user), static_cast<unsigned>(pad_));
        held_ = ~0u;  // (a button still held from the game: not pressed here)
    }
    void close() {
        if (pad_ >= 0) scePadClose(pad_);
        pad_ = -1;
    }
    unsigned pressed(float dt) {
        alignas(16) std::uint8_t d[256] = {};
        unsigned raw = 0, now = 0;
        if (pad_ < 0 || scePadReadState(pad_, d) < 0 || d[76] == 0) return held_ = ~0u, 0u;
        std::memcpy(&raw, d, 4);
        if (raw & 0x80000000u) return held_ = ~0u, 0u;  // (the PS menu is open)
        static const unsigned kMap[][2] = {{0x10, kUp}, {0x40, kDown}, {0x80, kLeft}, {0x20, kRight}, {0x4000, kCross}, {0x2000, kCircle}, {0x8000, kSquare},
                                           {0x1000, kTriangle}, {0x400, kL1}, {0x800, kR1}, {0x8, kOptions}};
        for (const auto& m : kMap)
            if (raw & m[0]) now |= m[1];
        if (d[4] < 48) now |= kLeft;
        if (d[4] > 208) now |= kRight;
        if (d[5] < 48) now |= kUp;
        if (d[5] > 208) now |= kDown;
        unsigned out = now & ~held_;
        const unsigned ways = now & (kUp | kDown | kLeft | kRight);
        if (ways != 0 && ways == (held_ & (kUp | kDown | kLeft | kRight))) {
            if ((repeat_ -= dt) <= 0) out |= ways, repeat_ = 0.09f;
        } else {
            repeat_ = 0.42f;
        }
        held_ = now;
        return out;
    }

private:
    int pad_ = -1;
    unsigned held_ = ~0u;
    float repeat_ = 0;
};

// ---- the sound: AudioOut's main port, whose output call waits for it ----
class Speaker {
public:
    explicit Speaker(Sound& sound) : sound_(sound) {}
    void open() {
        sceAudioOutInit();
        port_ = sceAudioOutOpen(0xff, 0, 0, kFrames, Sound::kRate, 1);
        say("audio port 0x%x", static_cast<unsigned>(port_));
        if (port_ < 0) return;
        int full[8];
        std::fill(std::begin(full), std::end(full), 0x8000);
        sceAudioOutSetVolume(port_, 3, full);
        run_ = true;
        thread_ = std::thread([this] {
            alignas(64) static std::int16_t pieces[2][kFrames * 2];  // (the one before may still be read)
            bool told = false;
            for (int i = 0; run_; i ^= 1) {
                sound_.render(pieces[i], kFrames);
                if (const int r = sceAudioOutOutput(port_, pieces[i]); r < 0) {
                    if (!told) told = true, say("sceAudioOutOutput: 0x%08x", static_cast<unsigned>(r));
                    usleep(5000);
                }
            }
            sceAudioOutOutput(port_, nullptr);  // (what is queued played)
        });
    }
    void close() {
        run_ = false;
        if (thread_.joinable()) thread_.join();
        if (port_ >= 0) sceAudioOutClose(port_);
        port_ = -1;
    }

private:
    static constexpr int kFrames = 512;
    Sound& sound_;
    std::thread thread_;
    std::atomic<bool> run_{false};
    int port_ = -1;
};

// (the console's own time zone, its minutes from UTC, and summer time: parameters 4 and 5)
std::string at_time(const char* format) {
    int zone = 0, summer = 0;
    if (sceSystemServiceParamGetInt(4, &zone) < 0) zone = 0;
    if (sceSystemServiceParamGetInt(5, &summer) < 0) summer = 0;
    const std::time_t now = std::time(nullptr) + 60 * (zone + (summer != 0 ? 60 : 0));
    std::tm tm{};
    gmtime_r(&now, &tm);
    char s[64];
    return std::string(s, std::strftime(s, sizeof s, format, &tm));
}

int console_language() {  // (among kLanguages; the ones the launcher has not: English)
    int v = 1;
    if (sceSystemServiceParamGetInt(1, &v) < 0) return 1;
    switch (v) {
        case 2: case 22: return 2;   // French, Canadian French
        case 3: case 20: return 3;   // Spanish, Latin America's
        case 4: return 4;
        case 5: return 0;
        default: return 1;
    }
}
}  // namespace

int main(int argc, char** argv) {
    mkdir("/app0/data", 0777);
    mkdir("/app0/data/launcher", 0777);
    chmod("/app0/data", 0777), chmod("/app0/data/launcher", 0777);  // (for FTP)
    rename("/app0/data/launcher/launcher.txt", "/app0/data/launcher/launcher.prev.txt");
    if (const int fd = open("/app0/data/launcher/launcher.txt", O_WRONLY | O_CREAT | O_TRUNC | O_APPEND, 0666); fd >= 0) g_log = fd, fchmod(fd, 0777);
    for (const int s : {SIGSEGV, SIGBUS, SIGILL, SIGFPE, SIGABRT, SIGSYS}) signal(s, on_signal);
    say("rac-native-launcher for the PS5, %s", LAUNCHER_VERSION);
    std::vector<std::string> args;
    for (int i = 0; i < argc; ++i)
        if (argv[i] != nullptr) args.emplace_back(argv[i]), say("argument %d: %s", i, argv[i]);

    static Screen screen;
    static Pad pad;
    static Sound sound;
    sound.music(read_file(std::string(kRoot) + "/launcher/music.mp3"));
    static Speaker speaker(sound);
    sceUserServiceInitialize(nullptr);
    scePadInit();
    pad.open();
    // (a game just ended may hold the display for a moment)
    bool shown = false;
    for (int i = 0; i < 50 && !shown; ++i)
        if (!(shown = screen.open())) screen.close(), usleep(100000);

    Host host;
    host.root = kRoot;
    host.version = LAUNCHER_VERSION;
    host.language = console_language();
    host.sound = [](Sfx s) {
        if (s == Sfx::kLaunch) sound.game(true);
        sound.play(s);
    };
    host.hush = [] { sound.stop(); };
    host.volumes = [](int effects, int ambience) { sound.volumes(effects, ambience); };
    host.clock = [] { return at_time("%H:%M"); };
    host.stamp = [] { return at_time("%Y%m%d-%H%M%S"); };
    const auto become = [](const char* path, const char* const* list) {
        say("LoadExec %s", path);
        screen.close();
        pad.close();
        speaker.close();
        const int r = sceSystemServiceLoadExec(path, list);
        for (int i = 0; r >= 0 && i < 600; ++i) usleep(100000);  // (accepted: the process is replaced a moment later)
        say("LoadExec: 0x%08x", static_cast<unsigned>(r));
        pad.open();
        sound.game(false);
        speaker.open();
        if (!screen.open()) say("no picture after it");
        return r;
    };
    host.start = [become](const std::string& program, const std::vector<std::string>& more) {
        const std::string path = kRoot + program;
        std::vector<const char*> list;
        for (const std::string& a : more) list.push_back(a.c_str());
        list.push_back(nullptr);
        return become(path.c_str(), list.data());
    };
    host.quit = [become] { become("exit", nullptr); };

    static App app(std::move(host), args);
    speaker.open();  // (the volumes known)
    int zone = -1, summer = -1;
    sceSystemServiceParamGetInt(4, &zone), sceSystemServiceParamGetInt(5, &summer);
    say("time zone %d, summer time %d", zone, summer);
    say("ready");
    using Clock = std::chrono::steady_clock;
    auto last = Clock::now();
    double drawing = 0;
    for (unsigned n = 1;; ++n) {
        const auto now = Clock::now();
        const float dt = std::min(0.1f, std::chrono::duration<float>(now - last).count());
        last = now;
        app.update(pad.pressed(dt), dt);
        const auto t0 = Clock::now();
        const Image& im = app.draw();
        drawing += std::chrono::duration<double, std::milli>(Clock::now() - t0).count();
        if (shown) screen.show(im);
        else usleep(16000);
        if (n == 1) sceSystemServiceHideSplashScreen();
        if (n == 120) say("a picture is drawn in %.1f ms", drawing / n);
    }
}
