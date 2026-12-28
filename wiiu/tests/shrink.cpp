// wiiu/tests/shrink.cpp: shrink.h's pictures: one colour stays itself, a part redrawn equals the whole redrawn, a mean is a mean.
#include "../src/shrink.h"

#include <cstdio>
#include <cstdlib>

int main() {
    using namespace launcher;
    for (const auto& [w, h] : {std::pair{1280, 720}, std::pair{1920, 1080}}) {
        constexpr int kW = 854, kH = 480, kPitch = 896;
        Shrink shrink(w, h, kW, kH);
        Image im(w, h, 0xff30a0f1u);  // (r f1, g a0, b 30)
        std::vector<std::uint32_t> pad(kPitch * kH, 0), all(kPitch * kH, 0), tv(static_cast<std::size_t>(w * h));
        const Area whole = shrink.show(im, {0, 0, w, h}, pad.data(), kPitch);
        if (whole.w != kW || whole.h != kH) return std::puts("FAIL: the whole picture"), 1;
        for (int y = 0; y < kH; ++y)
            for (int x = 0; x < kPitch; ++x)
                if (pad[static_cast<std::size_t>(y * kPitch + x)] != (x < kW ? 0xf1a030ffu : 0u)) return std::printf("FAIL: %d,%d is %08x\n", x, y, pad[static_cast<std::size_t>(y * kPitch + x)]), 1;
        std::srand(1);
        for (int n = 0; n < 60; ++n) {
            const int x = std::rand() % w, y = std::rand() % h;
            const Area a = {x, y, 1 + std::rand() % (w - x), 1 + std::rand() % (h - y)};
            for (int j = a.y; j < a.y + a.h; ++j)
                for (int i = a.x; i < a.x + a.w; ++i) im.px[static_cast<std::size_t>(j * w + i)] = 0xff000000u | (static_cast<std::uint32_t>(std::rand()) & 0xffffff);
            shrink.show(im, a, pad.data(), kPitch);
            show_copy(im, a, tv.data(), w);
        }
        shrink.show(im, {0, 0, w, h}, all.data(), kPitch);
        if (pad != all) return std::puts("FAIL: parts and whole differ"), 1;
        double off = 0;  // (against the mean worked out plainly)
        for (int y = 0; y < kH; y += 7)
            for (int x = 0; x < kW; x += 7) {
                const double kx = double(w) / kW, ky = double(h) / kH;
                double sum = 0, n = 0;
                for (int j = int(y * ky); j < h && j < (y + 1) * ky; ++j)
                    for (int i = int(x * kx); i < w && i < (x + 1) * kx; ++i) {
                        const double k = (std::min<double>(i + 1, (x + 1) * kx) - std::max<double>(i, x * kx)) * (std::min<double>(j + 1, (y + 1) * ky) - std::max<double>(j, y * ky));
                        sum += k * (im.px[static_cast<std::size_t>(j * w + i)] & 255), n += k;
                    }
                off = std::max(off, std::abs(sum / n - (pad[static_cast<std::size_t>(y * kPitch + x)] >> 24)));
            }
        std::printf("%d x %d: at most %.2f off the mean\n", w, h, off);
        if (off > 1.5) return std::puts("FAIL: not the mean"), 1;
    }
    std::puts("shrink: ok");
}
