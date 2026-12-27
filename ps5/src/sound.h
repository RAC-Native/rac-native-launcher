#pragma once
// ps5/src/sound.h: the desktop launcher's sounds (src/renderer/src/sound.ts, made there with Web Audio), made here by hand: bleeps
// through a small echo over a quiet ambience of space. No sound files.
#include <cstdint>
#include <mutex>
#include <vector>

namespace launcher {

enum class Sfx { kMove, kSelect, kBack, kTick, kCourse, kLaunch, kDone, kError, kIntro };

class Sound {
public:
    static constexpr int kRate = 48000;
    Sound();
    void play(Sfx s);                       // (from any thread)
    void stop();                            // the long sounds cut (the intro skipped)
    void volumes(int effects, int ambience);  // 0 to 100
    void game(bool starting);               // the ambience fades out as a game starts, and in again
    void render(std::int16_t* stereo, int frames);

private:
    enum class Wave { kFm, kSquare, kSaw, kNoise, kPing };
    struct Voice {
        Wave wave;
        float f0, f1, c0, c1, ratio, depth, volume, attack, seconds;
        int wait, at = 0;
        double phase = 0, other = 0;
        float z1 = 0, z2 = 0;  // (the filter's)
    };
    struct Filter {
        float b0, b1, b2, a1, a2;
        float run(float x, float& z1, float& z2) const {
            const float y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            return y;
        }
    };
    static Filter low(float hz, float q_db);
    static Filter band(float hz, float q);
    void fm(float f0, float f1, float at, float seconds, float volume, float ratio, float depth);
    void synth(Wave w, float f0, float f1, float c0, float c1, float at, float seconds, float volume);
    void whoosh(float f0, float f1, float at, float seconds, float volume);
    void add(const Voice& v) { voices_.push_back(v); }
    float voice(Voice& v);
    float ambience();
    float noise() { return seed_ = seed_ * 1664525u + 1013904223u, static_cast<float>(seed_ >> 8) / 8388608.0f - 1; }

    std::mutex mutex_;
    std::vector<Voice> voices_;
    std::vector<float> echo_;
    std::size_t echo_at_ = 0;
    Filter dark_, hull_{}, air_{};
    float dark1_ = 0, dark2_ = 0, hull1_ = 0, hull2_ = 0, air1_ = 0, air2_ = 0;
    float effects_ = 0.8f, ambient_ = 0.6f, level_ = 0;
    bool game_ = false;
    double saws_[3] = {};
    std::int64_t time_ = 0, ping_ = 4 * kRate;
    unsigned seed_ = 1;
};

}  // namespace launcher
