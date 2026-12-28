// ps5/src/sound.cpp: sound.h's sounds, with sound.ts's numbers.
#include "sound.h"

#include <algorithm>
#include <cmath>
#include <cstring>

#define MINIMP3_IMPLEMENTATION
#define MINIMP3_ONLY_MP3
#define MINIMP3_NO_SIMD
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wall"
#pragma GCC diagnostic ignored "-Wextra"
#include "../third_party/minimp3.h"
#pragma GCC diagnostic pop

namespace launcher {
namespace {
constexpr float kPi = 3.14159265f, kStep = 1.0f / Sound::kRate;
constexpr float kEffects = 0.55f, kMusic = 0.55f;
constexpr float kMaster = 5;  // (what Web Audio's compressor adds to quiet sounds, and a little for a television across the room)
// The samples between two looks at a voice's volume, pitch and filter, which move slowly: one, unless the console's processor is slow
// (the Wii U's: every sample of every voice took it more time than the sound lasts)
#ifdef LAUNCHER_SOUND_HOLD
constexpr int kHold = LAUNCHER_SOUND_HOLD;
#else
constexpr int kHold = 1;
#endif
constexpr std::size_t kEcho = static_cast<std::size_t>(0.19f * Sound::kRate);

// (a step without its harsh corner: the polynomial band-limited step)
float corner(double t, double dt) {
    if (t < dt) return static_cast<float>(t / dt + t / dt - t / dt * (t / dt) - 1);
    if (t > 1 - dt) return static_cast<float>((t - 1) / dt * ((t - 1) / dt) + 2 * (t - 1) / dt + 1);
    return 0;
}
float saw(double t, double dt) { return static_cast<float>(2 * t - 1) - corner(t, dt); }
float square(double t, double dt) { return (t < 0.5 ? 1.0f : -1.0f) + corner(t, dt) - corner(std::fmod(t + 0.5, 1.0), dt); }
float sweep(float a, float b, float k) { return a == b ? a : a * std::pow(b / a, std::min(k, 1.0f)); }
}  // namespace

Sound::Filter Sound::low(float hz, float q_db) {  // (Web Audio's low-pass: its Q is in decibels)
    const float w = 2 * kPi * std::min(hz, 20000.0f) * kStep, a = std::sin(w) / 2 / std::pow(10.0f, q_db / 20), c = std::cos(w), n = 1 / (1 + a);
    return {(1 - c) / 2 * n, (1 - c) * n, (1 - c) / 2 * n, -2 * c * n, (1 - a) * n};
}
Sound::Filter Sound::band(float hz, float q) {
    const float w = 2 * kPi * std::min(hz, 20000.0f) * kStep, a = std::sin(w) / 2 / q, c = std::cos(w), n = 1 / (1 + a);
    return {a * n, 0, -a * n, -2 * c * n, (1 - a) * n};
}

struct Sound::Player {
    std::string file;
    std::size_t at = 0;
    mp3dec_t decoder;
    std::int16_t pcm[MINIMP3_MAX_SAMPLES_PER_FRAME];
    int channels = 0, count = 0, next = 0;  // (the frame decoded: its samples a channel, the one to play)
    explicit Player(std::string f) : file(std::move(f)) { mp3dec_init(&decoder); }
    // the next frame; the file's beginning again after its end. False: nothing in it to play
    bool more() {
        for (int turns = 0; turns < 2;) {
            mp3dec_frame_info_t info{};
            const std::size_t left = file.size() - at;
            count = left == 0 ? 0 : mp3dec_decode_frame(&decoder, reinterpret_cast<const std::uint8_t*>(file.data()) + at, static_cast<int>(left), pcm, &info);
            at += static_cast<std::size_t>(info.frame_bytes);
            if (count > 0 && info.hz == kRate) {
                channels = info.channels, next = 0;
                return true;
            }
            if (left == 0 || info.frame_bytes == 0) at = 0, ++turns, mp3dec_init(&decoder);
        }
        return false;
    }
    bool take(float& l, float& r) {
        if (next >= count && !more()) return false;
        l = static_cast<float>(pcm[next * channels]) / 32768, r = static_cast<float>(pcm[next * channels + channels - 1]) / 32768;
        ++next;
        return true;
    }
};

Sound::Sound() : echo_(kEcho, 0.0f), dark_(low(2200, 1)) { voices_.reserve(64); }
Sound::~Sound() = default;
void Sound::music(std::string mp3) {
    const std::lock_guard lock(mutex_);
    player_ = mp3.empty() ? nullptr : std::make_unique<Player>(std::move(mp3));
}

void Sound::fm(float f0, float f1, float at, float seconds, float volume, float ratio, float depth) {
    add({Wave::kFm, f0, f1, 0, 0, ratio, depth, volume, 0.006f, seconds, static_cast<int>(at * kRate)});
}
void Sound::synth(Wave w, float f0, float f1, float c0, float c1, float at, float seconds, float volume) {
    add({w, f0, f1, c0, c1, 0, 0, volume, 0.006f, seconds, static_cast<int>(at * kRate)});
}
void Sound::whoosh(float f0, float f1, float at, float seconds, float volume) {
    add({Wave::kNoise, 0, 0, f0, f1, 0, 0, volume, seconds * 0.45f, seconds, static_cast<int>(at * kRate)});
}

void Sound::play(Sfx s) {
    const std::lock_guard lock(mutex_);
    if (effects_ <= 0 || voices_.size() > 48) return;
    switch (s) {
        case Sfx::kMove: fm(2093, 1568, 0, 0.05f, 0.05f, 3, 0.4f); break;
        case Sfx::kTick: synth(Wave::kSquare, 1400, 1400, 3000, 900, 0, 0.035f, 0.035f); break;
        case Sfx::kSelect:
            fm(784, 784, 0, 0.06f, 0.07f, 2, 1.2f);
            fm(1568, 1568, 0.06f, 0.12f, 0.06f, 2, 1.2f);
            break;
        case Sfx::kBack:
            fm(1175, 1175, 0, 0.06f, 0.06f, 2, 1);
            fm(587, 523, 0.06f, 0.12f, 0.06f, 2, 1);
            break;
        case Sfx::kCourse:
            whoosh(300, 3200, 0, 0.42f, 0.16f);
            synth(Wave::kSaw, 110, 330, 400, 2400, 0, 0.4f, 0.04f);
            fm(1320, 1760, 0.3f, 0.12f, 0.04f, 3, 0.6f);
            break;
        case Sfx::kLaunch:
            synth(Wave::kSaw, 55, 220, 200, 3000, 0, 1.1f, 0.07f);
            synth(Wave::kSquare, 82, 330, 300, 2500, 0.05f, 1.0f, 0.03f);
            whoosh(200, 5000, 0.15f, 1.0f, 0.2f);
            fm(1047, 1047, 0, 0.08f, 0.05f, 2, 1);
            fm(1568, 1568, 0.09f, 0.08f, 0.05f, 2, 1);
            fm(2093, 2093, 0.18f, 0.3f, 0.05f, 2, 1);
            break;
        case Sfx::kDone: {
            float at = 0;
            for (const float f : {523.0f, 784.0f, 1047.0f, 1568.0f}) fm(f, f, at, 0.22f, 0.06f, 2, 0.9f), at += 0.09f;
            break;
        }
        case Sfx::kIntro:  // (with intro.cpp's times: the scene coming near, the ship's flight, its arrival with the name)
            hold_ = static_cast<int>(3.4f * kRate);
            add({Wave::kSaw, 55, 55, 90, 620, 0, 0, 0.085f, 1.6f, 4.6f, 0});
            add({Wave::kSaw, 82.6f, 82.6f, 90, 760, 0, 0, 0.055f, 1.8f, 4.6f, 0});
            whoosh(160, 5200, 0.7f, 2.5f, 0.30f);
            fm(120, 41, 2.75f, 1.1f, 0.26f, 1, 0.3f);
            for (const float f : {261.6f, 392.0f, 523.3f, 784.0f}) fm(f, f, 2.78f, 2.4f, 0.055f, 2, 0.7f);
            fm(1568, 1568, 3.02f, 0.9f, 0.035f, 3, 0.4f);
            fm(2093, 2093, 3.16f, 1.1f, 0.030f, 3, 0.4f);
            break;
        case Sfx::kError:
            synth(Wave::kSquare, 196, 185, 900, 500, 0, 0.14f, 0.06f);
            synth(Wave::kSquare, 147, 139, 900, 400, 0.16f, 0.22f, 0.06f);
            break;
    }
}

void Sound::volumes(int effects, int music) {
    const std::lock_guard lock(mutex_);
    effects_ = static_cast<float>(std::clamp(effects, 0, 100)) / 100;
    music_ = static_cast<float>(std::clamp(music, 0, 100)) / 100;
}
void Sound::stop() {
    const std::lock_guard lock(mutex_);
    hold_ = 0;
    for (Voice& v : voices_)
        if (v.wait > 0) v.at = static_cast<int>(v.seconds * kRate) + 1;  // (not begun: gone)
        else if (v.seconds > 1.5f) v.volume = std::min(v.volume, 0.0002f);
}
void Sound::game(bool starting) {
    const std::lock_guard lock(mutex_);
    game_ = starting;
}

float Sound::voice(Voice& v) {
    if (v.wait > 0) return --v.wait, 0.0f;
    if (v.at % kHold == 0) {
        const float t = static_cast<float>(v.at) * kStep, k = t / v.seconds;
        // (up to the volume and down again, evenly to the ear)
        const auto envelope = [&v](float at) { return at < v.attack ? sweep(0.0001f, v.volume, at / v.attack) : sweep(v.volume, 0.0001f, (at - v.attack) / (v.seconds - v.attack)); };
        v.loud = envelope(t);
        v.louder = kHold == 1 ? 0 : (envelope(t + kHold * kStep) - v.loud) / kHold;
        if (v.wave == Wave::kNoise) v.filter = band(sweep(v.c0, v.c1, k), 4);
        else {
            v.f = sweep(v.f0, v.f1, k);
            if (v.wave != Wave::kFm) v.filter = low(sweep(v.c0, v.c1, k), 9);
            else v.shake = v.depth <= 0 ? 0 : sweep(v.f0 * v.depth, std::max(1.0f, v.f0 * v.depth * 0.1f), k);
        }
    } else v.loud += v.louder;
    ++v.at;
    const auto turn = [](double& phase, float hz) {
        phase += static_cast<double>(hz) * kStep;
        phase -= std::floor(phase);
        return phase;
    };
    float x = 0;
    if (v.wave == Wave::kNoise) {
        x = v.filter.run(noise(), v.z1, v.z2);
    } else if (v.wave == Wave::kFm) {
        const float bend = v.depth <= 0 ? 0 : v.shake * std::sin(2 * kPi * static_cast<float>(turn(v.other, v.f * v.ratio)));
        x = std::sin(2 * kPi * static_cast<float>(turn(v.phase, v.f + bend)));
    } else {
        const double p = turn(v.phase, v.f), step = static_cast<double>(v.f) * kStep;
        x = v.filter.run(v.wave == Wave::kSaw ? saw(p, step) : square(p, step), v.z1, v.z2);
    }
    return x * v.loud;
}

void Sound::render(std::int16_t* out, int frames) {
    const std::lock_guard lock(mutex_);
    for (int i = 0; i < frames; ++i) {
        // the music, waiting where it is while it is not heard
        if (hold_ > 0) --hold_;
        const float want = game_ || hold_ > 0 ? 0 : kMusic * music_, most = kMusic * kStep / (want > level_ ? 2.5f : 0.6f);
        level_ += std::clamp(want - level_, -most, most);
        float left = 0, right = 0;
        if (level_ > 0 && player_ != nullptr && !player_->take(left, right)) player_.reset();
        float fx = 0;
        for (Voice& v : voices_) fx += voice(v);
        fx *= kEffects * effects_;
        const float back = dark_.run(echo_[echo_at_], dark1_, dark2_);
        echo_[echo_at_] = fx + back * 0.32f;
        echo_at_ = (echo_at_ + 1) % kEcho;
        const float x = std::tanh((fx + back * 0.35f) * kMaster);
        out[2 * i] = static_cast<std::int16_t>(std::lround(std::clamp(x + left * level_, -1.0f, 1.0f) * 32000));
        out[2 * i + 1] = static_cast<std::int16_t>(std::lround(std::clamp(x + right * level_, -1.0f, 1.0f) * 32000));
        if ((i & 63) == 0) std::erase_if(voices_, [](const Voice& v) { return static_cast<float>(v.at) * kStep >= v.seconds; });
    }
}

}  // namespace launcher
