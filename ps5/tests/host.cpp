// ps5/tests/host.cpp: the launcher on a computer: host <the app's folder> <out folder> <script>. The script's words: a button's name
// (pressed for one picture), wait (a second and a half), shot:<name> (the picture written as <name>.ppm), arg:<text> (given at the start), sounds (every sound
// one after the other, written as sounds.wav: heard, and not cut). LAUNCHER_CONSOLE=wiiu: as on the Wii U (the app's folder is the SD
// card, with what the program ships in <card>/content), LAUNCHER_SCALE: the picture's. turn: the picture drawn where it changed only,
// for a second, and compared with the whole of it.
#include "../src/app.h"

#include <cstdio>
#include <cstdlib>
#include <map>

static bool sounds(const std::string& path);

// What draw_changes leaves on the screen is what draw would have put there, press after press
static bool turns(launcher::App& app, launcher::App& whole) {
    using namespace launcher;
    int drawn = 0, planets = 0, none = 0;
    for (const unsigned b : {0u, unsigned{kRight}, 0u, unsigned{kLeft}, unsigned{kOptions}, unsigned{kDown}, unsigned{kDown}, unsigned{kDown}, unsigned{kCross}, 0u, 0u, 0u, 0u, 0u, 0u, unsigned{kCircle},
                             unsigned{kSquare}, unsigned{kCircle}, unsigned{kCircle}, 0u, unsigned{kCircle}, 0u})
        for (int k = 0; k < 14; ++k) {  // (0.7 s)
            app.update(k == 0 ? b : 0, 0.05f), whole.update(k == 0 ? b : 0, 0.05f);
            Area a;
            const Image &one = app.draw_changes(a), &other = whole.draw();
            ++(a.w == 0 ? none : a.w == one.w ? drawn : planets);
            if (one.px != other.px) return std::printf("turn: a different picture (button %u, %d)\n", b, k), false;
        }
    std::printf("turn: %d whole, %d the planet alone, %d nothing\n", drawn, planets, none);
    return drawn > 0 && planets > 0 && none > 0;
}

int main(int argc, char** argv) {
    using namespace launcher;
    if (argc < 3) return 2;
    std::vector<std::string> args;
    for (int i = 3; i < argc; ++i)
        if (std::string(argv[i]).rfind("arg:", 0) == 0) args.push_back(argv[i] + 4);
    Host h;
    h.root = argv[1];
    if (const char* c = std::getenv("LAUNCHER_CONSOLE"); c != nullptr && std::string(c) == "wiiu") h.console = kWiiU, h.shipped = h.root + "/content";
    if (const char* s = std::getenv("LAUNCHER_SCALE"); s != nullptr) h.scale = std::strtof(s, nullptr);
    h.language = std::getenv("LAUNCHER_LANGUAGE") != nullptr ? std::atoi(std::getenv("LAUNCHER_LANGUAGE")) : 0;
    h.version = "test";
    h.clock = [] { return std::string("20:45"); };
    h.stamp = [] {
        static int n = 0;
        char s[32];
        std::snprintf(s, sizeof s, "20261226-2045%02d", n++);
        return std::string(s);
    };
    h.start = [](const std::string& p, const std::vector<std::string>& a) { return std::printf("start %s %s\n", p.c_str(), a.empty() ? "" : a[0].c_str()), std::getenv("LAUNCHER_STARTS") != nullptr ? Host::kStarted : -1; };
    h.quit = [] { std::printf("quit\n"); };
    App app(h, args);
    const std::map<std::string, unsigned> names = {{"up", kUp}, {"down", kDown}, {"left", kLeft}, {"right", kRight}, {"cross", kCross}, {"circle", kCircle},
                                                   {"square", kSquare}, {"triangle", kTriangle}, {"l1", kL1}, {"r1", kR1}, {"options", kOptions}};
    for (int i = 3; i < argc; ++i) {
        const std::string w = argv[i];
        if (w.rfind("arg:", 0) == 0) continue;
        if (w == "wait") {
            for (int k = 0; k < 90; ++k) app.update(0, 1.0f / 60);
        } else if (w == "turn") {
            App whole(h, args);  // (drawn whole each time)
            if (!turns(app, whole)) return 1;
        } else if (w.rfind("shot:", 0) == 0) {
            const Image& im = app.draw();
            std::FILE* f = std::fopen((std::string(argv[2]) + "/" + w.substr(5) + ".ppm").c_str(), "wb");
            if (f == nullptr) return 1;
            std::fprintf(f, "P6 %d %d 255\n", im.w, im.h);
            for (const std::uint32_t p : im.px) std::fputc(static_cast<int>(p & 255), f), std::fputc(static_cast<int>(p >> 8 & 255), f), std::fputc(static_cast<int>(p >> 16 & 255), f);
            std::fclose(f);
        } else if (w == "sounds") {
            if (!sounds(std::string(argv[2]) + "/sounds.wav")) return 1;
        } else if (names.count(w) != 0) {
            app.update(names.at(w), 1.0f / 60);
        } else {
            std::fprintf(stderr, "?? %s\n", w.c_str());
            return 2;
        }
    }
}

static bool sounds(const std::string& path) {
    using namespace launcher;
    static Sound s;
    std::vector<std::int16_t> all;
    const auto listen = [&](float seconds) {
        const std::size_t from = all.size();
        for (int n = static_cast<int>(seconds * Sound::kRate / 512); n > 0; --n) all.resize(all.size() + 1024), s.render(&all[all.size() - 1024], 512);
        int most = 0;
        for (std::size_t i = from; i < all.size(); ++i) most = std::max(most, std::abs(static_cast<int>(all[i])));
        return most;
    };
    s.music(read_file(path.substr(0, path.rfind('/')) + "/music.mp3"));
    s.volumes(80, 0);
    bool good = listen(0.2f) == 0;
    for (const Sfx x : {Sfx::kMove, Sfx::kTick, Sfx::kSelect, Sfx::kBack, Sfx::kCourse, Sfx::kLaunch, Sfx::kDone, Sfx::kError, Sfx::kIntro}) {
        s.play(x);
        const int most = listen(x == Sfx::kIntro ? 6 : 1.8f);
        std::printf("sound %d: %d\n", static_cast<int>(x), most);
        good = good && most > 600 && most < 30000;
    }
    s.volumes(80, 60);
    listen(3);
    const int hum = listen(5);
    s.game(true);
    listen(3);
    const int left = listen(0.5f);
    std::printf("music: %d, as a game starts: %d\n", hum, left);
    good = good && hum > 1500 && hum < 16000 && left < 40;
    std::FILE* f = std::fopen(path.c_str(), "wb");
    if (f == nullptr) return false;
    const auto put = [f](unsigned v, int n) {
        for (; n > 0; --n, v >>= 8) std::fputc(static_cast<int>(v & 255), f);
    };
    const unsigned size = static_cast<unsigned>(all.size() * 2);
    std::fputs("RIFF", f), put(36 + size, 4), std::fputs("WAVEfmt ", f), put(16, 4), put(1, 2), put(2, 2), put(Sound::kRate, 4), put(Sound::kRate * 4, 4), put(4, 2), put(16, 2);
    std::fputs("data", f), put(size, 4), std::fwrite(all.data(), 2, all.size(), f);
    return std::fclose(f) == 0 && good;
}
