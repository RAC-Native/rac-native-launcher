// ps5/tests/host.cpp: the launcher on a computer: host <the app's folder> <out folder> <script>. The script's words: a button's name
// (pressed for one picture), wait (a second), shot:<name> (the picture written as <name>.ppm), arg:<text> (given at the start).
#include "../src/app.h"

#include <cstdio>
#include <cstdlib>
#include <map>

int main(int argc, char** argv) {
    using namespace launcher;
    if (argc < 3) return 2;
    std::vector<std::string> args;
    for (int i = 3; i < argc; ++i)
        if (std::string(argv[i]).rfind("arg:", 0) == 0) args.push_back(argv[i] + 4);
    Host h;
    h.root = argv[1];
    h.language = std::getenv("LAUNCHER_LANGUAGE") != nullptr ? std::atoi(std::getenv("LAUNCHER_LANGUAGE")) : 0;
    h.version = "test";
    h.clock = [] { return std::string("20:45"); };
    h.stamp = [] {
        static int n = 0;
        char s[32];
        std::snprintf(s, sizeof s, "20261226-2045%02d", n++);
        return std::string(s);
    };
    h.start = [](const std::string& p, const std::vector<std::string>& a) { return std::printf("start %s %s\n", p.c_str(), a.empty() ? "" : a[0].c_str()), -1; };
    h.quit = [] { std::printf("quit\n"); };
    App app(h, args);
    const std::map<std::string, unsigned> names = {{"up", kUp}, {"down", kDown}, {"left", kLeft}, {"right", kRight}, {"cross", kCross}, {"circle", kCircle},
                                                   {"square", kSquare}, {"triangle", kTriangle}, {"l1", kL1}, {"r1", kR1}, {"options", kOptions}};
    for (int i = 3; i < argc; ++i) {
        const std::string w = argv[i];
        if (w.rfind("arg:", 0) == 0) continue;
        if (w == "wait") {
            for (int k = 0; k < 60; ++k) app.update(0, 1.0f / 60);
        } else if (w.rfind("shot:", 0) == 0) {
            const Image& im = app.draw();
            std::FILE* f = std::fopen((std::string(argv[2]) + "/" + w.substr(5) + ".ppm").c_str(), "wb");
            if (f == nullptr) return 1;
            std::fprintf(f, "P6 %d %d 255\n", im.w, im.h);
            for (const std::uint32_t p : im.px) std::fputc(static_cast<int>(p & 255), f), std::fputc(static_cast<int>(p >> 8 & 255), f), std::fputc(static_cast<int>(p >> 16 & 255), f);
            std::fclose(f);
        } else if (names.count(w) != 0) {
            app.update(names.at(w), 1.0f / 60);
        } else {
            std::fprintf(stderr, "?? %s\n", w.c_str());
            return 2;
        }
    }
}
