#pragma once
// ps5/src/sound.h: the desktop launcher's sounds (src/renderer/src/sound.ts, made there with Web Audio), made here by hand: bleeps
// through a small echo, over the same music (an MP3 file, played as it is decoded).
#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

namespace launcher {

enum class Sfx { kMove, kSelect, kBack, kTick, kCourse, kLaunch, kDone, kError, kIntro };

class Sound {
public:
    static constexpr int kRate = 48000;
    Sound();
    ~Sound();
    void music(std::string mp3);            // the file, 48 kHz, played over and over (before the first render)
    void play(Sfx s);                       // (from any thread)
    void stop();                            // the long sounds cut (the intro skipped)
    void volumes(int effects, int music);   // 0 to 100
    void game(bool starting);               // the music fades out as a game starts, and in again
    void render(std::int16_t* stereo, int frames);

private:
    struct Player;  // (the music's)
    enum class Wave { kFm, kSquare, kSaw, kNoise };
    struct Filter {
        float b0, b1, b2, a1, a2;
        float run(float x, float& z1, float& z2) const {
            const float y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            return y;
        }
    };
    struct Voice {
        Wave wave;
        float f0, f1, c0, c1, ratio, depth, volume, attack, seconds;
        int wait, at = 0;
        double phase = 0, other = 0;
        float z1 = 0, z2 = 0;  // (the filter's)
        float loud = 0, louder = 0, f = 0, shake = 0;  // (worked out every kHold samples: the volume and its step, the pitch, FM's depth)
        Filter filter{};
    };
    static Filter low(float hz, float q_db);
    static Filter band(float hz, float q);
    void fm(float f0, float f1, float at, float seconds, float volume, float ratio, float depth);
    void synth(Wave w, float f0, float f1, float c0, float c1, float at, float seconds, float volume);
    void whoosh(float f0, float f1, float at, float seconds, float volume);
    void add(const Voice& v) { voices_.push_back(v); }
    float voice(Voice& v);
    float noise() { return seed_ = seed_ * 1664525u + 1013904223u, static_cast<float>(seed_ >> 8) / 8388608.0f - 1; }

    std::mutex mutex_;
    std::vector<Voice> voices_;
    std::vector<float> echo_;
    std::size_t echo_at_ = 0;
    Filter dark_;
    float dark1_ = 0, dark2_ = 0;
    float effects_ = 0.8f, music_ = 0.6f, level_ = 0;
    std::unique_ptr<Player> player_;
    int hold_ = 0;  // (the samples the music still waits: the intro has its own sound)
    bool game_ = false;
    unsigned seed_ = 1;
};

}  // namespace launcher
