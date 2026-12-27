// ps5/art/scene.cpp: the app's pictures (original art, drawn by this program): a ringed planet, its moons and a ship's trail round it.
// scene <width> <height> <samples a side> <view: 0 the home screen's, 1 the start's, 2 the icon's> <out.ppm> [no: without the trail, which the launcher's intro draws]
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V norm(V a) { return a * (1 / std::sqrt(dot(a, a))); }
static V mix(V a, V b, float t) { return a + (b - a) * t; }
static float sat(float x) { return std::clamp(x, 0.0f, 1.0f); }
static float step(float a, float b, float x) { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); }

static float hash(int x, int y, int z) {
    unsigned h = static_cast<unsigned>(x) * 374761393u + static_cast<unsigned>(y) * 668265263u + static_cast<unsigned>(z) * 2147483647u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return static_cast<float>((h ^ (h >> 16)) & 0xffffff) / 16777215.0f;
}
static float noise(V p) {
    const float fx = std::floor(p.x), fy = std::floor(p.y), fz = std::floor(p.z);
    const int x = static_cast<int>(fx), y = static_cast<int>(fy), z = static_cast<int>(fz);
    float u = p.x - fx, v = p.y - fy, w = p.z - fz;
    u = u * u * (3 - 2 * u), v = v * v * (3 - 2 * v), w = w * w * (3 - 2 * w);
    float r = 0;
    for (int i = 0; i < 8; ++i)
        r += hash(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2)) * ((i & 1) ? u : 1 - u) * ((i & 2) ? v : 1 - v) * ((i & 4) ? w : 1 - w);
    return r;
}
static float fbm(V p, int n) {
    float a = 0.5f, r = 0;
    for (; n > 0; --n, a *= 0.5f, p = p * 2.03f + V{17.1f, 3.7f, 9.2f}) r += a * noise(p);
    return r;
}

struct Ball {
    float x, y, r;
    V deep, mid, high, air;
    float scale, bands, seed;
};
static const V kSun = norm({-0.62f, 0.52f, 0.60f});

// (colour, and how much of the dot it covers)
static V ball(const Ball& b, float px, float py, float& cover, V& glow, float shadow) {
    const float dx = (px - b.x) / b.r, dy = (py - b.y) / b.r, d2 = dx * dx + dy * dy, d = std::sqrt(d2);
    glow = {0, 0, 0};
    const V side = norm({dx, dy, 0.15f});
    const float day = sat(dot(side, kSun) * 0.9f + 0.42f);
    if (d > 1) {
        const float k = std::exp(-(d - 1) * 15) * 0.85f + std::exp(-(d - 1) * 4.2f) * 0.20f;
        glow = b.air * (k * day);
        cover = 0;
        return {};
    }
    cover = 1;
    const V n = {dx, dy, std::sqrt(1 - d2)};
    // (leaning)
    const V q = {n.x * 0.93f + n.y * 0.36f, -n.x * 0.36f + n.y * 0.93f, n.z};
    const V s = q * b.scale + V{b.seed, b.seed * 0.7f, -b.seed};
    const V warp = {fbm(s * 1.4f, 5), fbm(s * 1.4f + V{5, 2, 1}, 5), fbm(s * 1.4f + V{1, 8, 3}, 5)};
    const float land = fbm(s + warp * 1.6f, 8), stripe = 0.5f + 0.5f * std::sin(q.y * b.bands + warp.x * 7 + land * 3);
    const float h = land * 0.72f + stripe * 0.30f;
    V c = mix(b.deep, b.mid, step(0.30f, 0.56f, h));
    c = mix(c, b.high, step(0.55f, 0.78f, h));
    // (relief: the light on the ground's slope)
    const float e = 0.012f, gx = fbm(s + V{e, 0, 0} + warp * 1.6f, 6) - fbm(s + warp * 1.6f, 6), gy = fbm(s + V{0, e, 0} + warp * 1.6f, 6) - fbm(s + warp * 1.6f, 6);
    const V bump = norm(n + V{-gx, -gy, 0} * 4.5f);
    const float lit = dot(bump, kSun), soft = dot(n, kSun);
    float light = sat(lit) * step(-0.12f, 0.25f, soft) * shadow;
    const float cloud = step(0.52f, 0.74f, fbm(q * (b.scale * 1.5f) + V{b.seed + 31, 4, 7} + warp, 7));
    c = mix(c, {1.0f, 0.93f, 0.86f}, cloud * 0.42f);
    V out = c * (light * 1.02f + 0.010f);
    const float rim = std::pow(1 - n.z, 3.2f);
    out = out + b.air * (rim * 1.05f * sat(soft + 0.32f)) + b.air * (0.05f * sat(soft + 0.2f));
    return out;
}

int main(int argc, char** argv) {
    if (argc < 6) return 2;
    const bool trail = argc < 7;
    const int w = std::atoi(argv[1]), h = std::atoi(argv[2]), ss = std::atoi(argv[3]), view = std::atoi(argv[4]);
    // (a scene 16 by 9, 1 unit high; the icon's a square of it)
    const float cx = view == 0 ? 1.23f : view == 1 ? 0.889f : 0.5f, cy = view == 0 ? 0.50f : view == 1 ? 0.60f : 0.60f, r = view == 0 ? 0.315f : view == 1 ? 0.255f : 0.245f;
    const Ball big = {cx, cy, r, {0.30f, 0.055f, 0.012f}, {0.88f, 0.29f, 0.045f}, {1.0f, 0.70f, 0.34f}, {1.0f, 0.50f, 0.18f}, 1.7f, 9, 4.2f};
    const Ball moons[] = {
        {cx - r * 1.62f, cy + r * 0.72f, r * 0.155f, {0.02f, 0.14f, 0.16f}, {0.06f, 0.46f, 0.42f}, {0.60f, 0.95f, 0.80f}, {0.20f, 0.95f, 0.85f}, 2.2f, 7, 11.0f},
        {cx + r * 1.28f, cy + r * 0.98f, r * 0.105f, {0.05f, 0.16f, 0.03f}, {0.24f, 0.55f, 0.08f}, {0.80f, 0.92f, 0.36f}, {0.60f, 1.0f, 0.30f}, 2.4f, 5, 23.0f},
        {cx + r * (view == 2 ? 1.42f : 1.05f), cy - r * (view == 2 ? 1.02f : 1.22f), r * 0.075f, {0.16f, 0.02f, 0.05f}, {0.60f, 0.07f, 0.12f}, {1.0f, 0.45f, 0.36f}, {1.0f, 0.25f, 0.30f}, 2.6f, 4, 37.0f},
    };
    const float lean = -0.33f, open = 0.27f, cl = std::cos(lean), sl = std::sin(lean);  // (the ring's plane)
    std::vector<V> stars;
    for (int i = 0; i < 1500; ++i) stars.push_back({hash(i, 1, 7) * 1.7778f, hash(i, 2, 7), std::pow(hash(i, 3, 7), 9.0f)});
    std::vector<unsigned char> out(static_cast<size_t>(w) * h * 3);
    const auto dot_at = [&](float x, float y) {
        // the sky
        const V p = {x * 1.5f, y * 1.5f, 0.3f};
        const V wv = {fbm(p * 1.3f + V{3, 1, 0}, 5), fbm(p * 1.3f + V{8, 2, 5}, 5), 0};
        const float cloud = step(0.36f, 0.86f, fbm(p * 1.2f + wv * 2.1f, 8)), cloud2 = step(0.42f, 0.88f, fbm(p * 1.7f + wv * 1.7f + V{20, 9, 2}, 8));
        const float near = std::exp(-((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (r * r * 7));
        V c = mix({0.0030f, 0.0050f, 0.016f}, {0.012f, 0.026f, 0.085f}, sat(near * 1.1f));
        c = c + V{0.010f, 0.10f, 0.15f} * (cloud * (0.20f + 0.9f * near)) + V{0.22f, 0.055f, 0.13f} * (cloud2 * cloud2 * (0.10f + 0.75f * near));
        c = c * (0.55f + 0.75f * fbm(p * 3 + wv * 2, 6));
        // the ring's plane here
        const float dx = x - cx, dy = y - cy, u = (dx * cl - dy * sl) / r, v = (dx * sl + dy * cl) / r / open, q = std::sqrt(u * u + v * v);
        const bool front = v < 0;
        float ring = 0;
        V rc = {};
        if (q > 1.32f && q < 2.10f) {
            const float t = (q - 1.32f) / 0.78f, grain = noise({q * 60, 2.5f, 1}) * 0.55f + noise({q * 170, 9.5f, 4}) * 0.45f;
            ring = step(0, 0.03f, t) * (1 - step(0.95f, 1, t)) * (0.35f + 0.65f * grain) * (1 - 0.93f * step(0.018f, 0.004f, std::fabs(t - 0.62f)));
            rc = mix({0.95f, 0.62f, 0.34f}, {0.36f, 0.72f, 0.80f}, step(0.30f, 0.95f, t)) * 0.85f;
            // (the planet's shadow on it, away from the sun)
            const float along = u * 0.80f + v * open * -0.62f, across = std::fabs(u * 0.62f + v * 0.62f);
            if (along > 0) rc = rc * (1 - 0.88f * (1 - step(0.72f, 1.02f, across)));
        }
        const auto lay = [&] { c = mix(c, rc, ring * 0.86f); };
        for (const Ball& m : moons) {
            float k;
            V glow;
            const V b = ball(m, x, y, k, glow, 1);
            c = k > 0 ? b : c + glow * 0.8f;
        }
        if (!front) lay();
        float k;
        V glow;
        // (the ring's shadow on the planet)
        const float sv = v - 0.55f, sq = std::sqrt(u * u + sv * sv);
        const V b = ball(big, x, y, k, glow, 1 - 0.55f * step(1.30f, 1.36f, sq) * (1 - step(1.62f, 1.70f, sq)) * (sv < 0 ? 1.0f : 0.0f));
        c = k > 0 ? b : c + glow;
        if (front) lay();
        // the ship's trail: an arc round the planet, brighter to its head
        if (trail) {
            const float tl = 0.42f, to = 0.50f, tc = std::cos(tl), ts = std::sin(tl), a = (dx * tc - dy * ts) / r, e = (dx * ts + dy * tc) / r / to, d = std::sqrt(a * a + e * e);
            float ang = std::atan2(e, a);  // (its head at 0.9, the tail going back under the planet)
            float back = 0.62f - ang;
            back -= std::floor(back / 6.2831853f) * 6.2831853f;
            const bool behind = e > 0 && k > 0;
            if (!behind && back < 4.6f) {
                const float grad = std::sqrt(a * a + e * e / (to * to)) / std::max(d, 0.01f), off = std::fabs(d - 1.62f) / std::max(grad, 0.4f), fade = std::pow(1 - back / 4.6f, 1.7f);
                const float core = std::exp(-off * off / 0.000018f * 0.6f), halo = std::exp(-off / 0.020f);
                c = c + V{0.75f, 1.0f, 1.0f} * (core * fade * 1.5f) + V{0.05f, 0.62f, 0.70f} * (halo * fade * 0.62f);
            }
            const float hx = std::cos(0.62f) * 1.62f, hy = std::sin(0.62f) * 1.62f * to, sx = (hx * tc + hy * ts) * r + cx, sy = (-hx * ts + hy * tc) * r + cy;
            const float hd = std::hypot(x - sx, y - sy) / r;
            c = c + V{0.85f, 1.0f, 1.0f} * (std::exp(-hd * hd / 0.00016f) * 3.0f) + V{0.10f, 0.75f, 0.85f} * (std::exp(-hd / 0.035f) * 0.9f);
        }
        return c;
    };
    // (the sky's stars after: points, drawn at the picture's size)
    std::vector<V> star(static_cast<size_t>(w) * h, V{0, 0, 0});
    const float wide = static_cast<float>(w) / h;
    for (const V& s : stars) {
        if (s.x > wide) continue;
        if (std::hypot(s.x - cx, s.y - cy) < r * 1.02f) continue;
        const float size = (0.45f + 2.3f * s.z) * h / 2160.0f * 1.5f + 0.25f, power = 0.04f + 1.5f * s.z, px = s.x * h, py = (1 - s.y) * h;
        for (int y = std::max(0, static_cast<int>(py - size * 5)); y < std::min(h, static_cast<int>(py + size * 5 + 1)); ++y)
            for (int x = std::max(0, static_cast<int>(px - size * 5)); x < std::min(w, static_cast<int>(px + size * 5 + 1)); ++x) {
                const float d2 = (x + 0.5f - px) * (x + 0.5f - px) + (y + 0.5f - py) * (y + 0.5f - py);
                star[static_cast<size_t>(y) * w + x] = star[static_cast<size_t>(y) * w + x] + mix({0.7f, 0.85f, 1}, {1, 0.86f, 0.7f}, hash(static_cast<int>(px), 5, 5)) * (power * std::exp(-d2 / (size * size)));
            }
    }
    const auto rows = [&](int from, int every) {
        for (int y = from; y < h; y += every)
            for (int x = 0; x < w; ++x) {
                V sum = {};
                for (int j = 0; j < ss; ++j)
                    for (int i = 0; i < ss; ++i) sum = sum + dot_at((x + (i + 0.5f) / ss) / h, 1 - (y + (j + 0.5f) / ss) / h);
                V c = sum * (1.0f / static_cast<float>(ss * ss));
                const float lum = dot(c, {0.3f, 0.6f, 0.1f});
                c = c + star[static_cast<size_t>(y) * w + x] * (1 - step(0.03f, 0.25f, lum));
                if (view == 0) c = c * (0.62f + 0.38f * step(0.15f, 0.85f, (x + 0.5f) / h));  // (the title's side darker)
                const auto tone = [&](float v, int salt) {
                    v = v * (2.51f * v + 0.03f) / (v * (2.43f * v + 0.59f) + 0.14f);  // (a film's curve)
                    v = std::pow(sat(v), 1 / 2.2f) * 255 + hash(x, y, salt) - 0.5f;
                    return static_cast<unsigned char>(std::clamp(v + 0.5f, 0.0f, 255.0f));
                };
                unsigned char* o = &out[(static_cast<size_t>(y) * w + x) * 3];
                o[0] = tone(c.x, 1), o[1] = tone(c.y, 2), o[2] = tone(c.z, 3);
            }
    };
    const int n = std::max(1u, std::thread::hardware_concurrency());
    std::vector<std::thread> t;
    for (int i = 0; i < n; ++i) t.emplace_back(rows, i, n);
    for (auto& x : t) x.join();
    std::FILE* f = std::fopen(argv[5], "wb");
    if (f == nullptr) return 1;
    std::fprintf(f, "P6 %d %d 255\n", w, h);
    std::fwrite(out.data(), 1, out.size(), f);
    return std::fclose(f);
}
