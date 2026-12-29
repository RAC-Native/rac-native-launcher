// ps5/src/app.cpp: app.h's launcher. The look is the desktop launcher's (src/renderer/src/styles.css), sized for a television.
#include "app.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <ctime>

namespace launcher {
namespace {
const Color kText = hex("#EAF0FF"), kText2 = hex("#BFD0F5"), kMuted = hex("#93A3C4"), kFaint = hex("#6F82AB");
const Color kAccent = hex("#FF8A1F"), kCyan = hex("#29D3C9"), kOkay = hex("#5BD18A"), kWarn = hex("#FFB060"), kBad = hex("#FF6A5A");
const Color kLine = hex("#1C2A4A"), kLine2 = hex("#2A3B63"), kDark = hex("#050814"), kPanel = {10, 17, 38, 205};
constexpr float kPlanetX = 1370, kPlanetY = 430, kPlanet = 560;  // (the library's)
constexpr float kLeftEdge = 96, kRightEdge = 1920 - 96;  // (a television may cut the edges)

std::vector<unsigned char> bytes(const std::string& path) {
    const std::string s = read_file(path);
    return {s.begin(), s.end()};
}
std::string lower(std::string s) {
    for (char& ch : s)
        if (ch >= 'A' && ch <= 'Z') ch = static_cast<char>(ch + 32);
    return s;
}
bool ends(const std::string& s, const std::string& e) { return s.size() >= e.size() && s.compare(s.size() - e.size(), e.size(), e) == 0; }
// What a setting's value is written as
std::string stored(const Json& def, int i) {
    if (def["stored"]) return def["stored"].at(static_cast<std::size_t>(i)).str();
    return std::to_string(static_cast<int>(def["first"].num()) + i);
}
std::string separator(const Json& manifest, const std::string& file) { return manifest["settingsFiles"][file]["sep"].str("="); }
// A console's folder or file for a game (console.h)
std::string place(std::string s, const std::string& id, const std::string& project) {
    for (const auto& [name, value] : {std::pair<std::string, const std::string&>{"{id}", id}, {"{project}", project}})
        for (std::size_t at; (at = s.find(name)) != std::string::npos;) s.replace(at, name.size(), value);
    return s;
}
// The settings that do nothing on a console: the window, the display's own, the updates; then the console's own choice
bool for_console(const Json& def, const Console& console) {
    static const char* const kNot[] = {"fullscreen", "window", "display", "renderer", "vsync", "gpu", "monitor", "fps_cap", "focus_pause", "video_driver", "update_check_off", "update_channel"};
    if (def["file"].str() == "launcher" || def["platforms"]) return false;
    for (const char* k : kNot)
        if (def["key"].str() == k) return false;
    return console.setting(def["file"].str("settings.ini"), def["key"].str());
}
}  // namespace

App::App(Host host, const std::vector<std::string>& args) : host_(std::move(host)), language_(host_.language), c_(host_.scale) {
    if (host_.shipped.empty()) host_.shipped = host_.root + "/launcher";
    const std::string fonts = host_.shipped + "/fonts/";
    display_ = std::make_unique<Font>(bytes(fonts + "display.ttf"));
    body_ = std::make_unique<Font>(bytes(fonts + "body.ttf"));
    strong_ = std::make_unique<Font>(bytes(fonts + "strong.ttf"));
    mono_ = std::make_unique<Font>(bytes(fonts + "mono.ttf"));
    if (discs()) old_layout(), make_folder(host_.root + "/isos");
    make_folder(own("")), make_folder(host_.root + host_.console.backups);
    load_games();
    load_prefs();
    find_discs();
    for (std::size_t i = 0; i < games_.size() && !exists(own("/launcher.json")); ++i)  // (the first time: a game there is)
        if (games_[i].state != State::kPlanned && games_[i].state != State::kAbsent) {
            chosen_ = static_cast<int>(i);
            break;
        }
    draw_background();

    // The game started last: back by itself, or stopped (its log says how), or closed from the home screen
    const std::string mark = own("/running.txt");
    std::string id = read_file(mark, 64), status;
    bool came_back = false;
    for (const std::string& a : args) {
        came_back = came_back || a.rfind("--from=", 0) == 0;
        if (a.rfind("--from=", 0) == 0) id = a.substr(7);
        if (a.rfind("--status=", 0) == 0) status = a.substr(9);
    }
    while (!id.empty() && static_cast<unsigned char>(id.back()) <= ' ') id.pop_back();
    remove(mark.c_str());
    for (std::size_t i = 0; i < games_.size() && !id.empty(); ++i) {
        if (games_[i].id != id) continue;
        chosen_ = static_cast<int>(i);
        const std::string end = host_.console.log ? read_end(log_of(games_[i]), 4096) : "";
        if (end.find("\nSTOPPED in ") == std::string::npos && (status.empty() || status == "0")) break;
        dialog_ = {};
        dialog_.open = true;
        dialog_.title = t(T::kCrashed, games_[i].title);
        dialog_.body = t(T::kCrashedText);
        std::vector<std::string> lines;
        for (std::size_t at = 0; at < end.size();) {
            const std::size_t to = std::min(end.find('\n', at), end.size());
            if (to > at) lines.push_back(end.substr(at, to - at));
            at = to + 1;
        }
        dialog_.lines.assign(lines.end() - static_cast<std::ptrdiff_t>(std::min<std::size_t>(lines.size(), 7)), lines.end());
        dialog_.yes = t(T::kSeeLog);
        dialog_.act = [this] { open_game(Page::kLog); };
        break;
    }
    if (!came_back && !dialog_.open && intro_on_ != 0) {
        intro_ = std::make_unique<Intro>(host_.shipped + "/intro.rgb");
        if (!intro_->ok()) intro_.reset();
        else draw_library();  // (its planets made now, not as the menu comes in)
    }
}

// The first test apps had one game in the app's own folder: its files moved to where the launcher keeps them (on the same disk: at once)
void App::old_layout() {
    const std::string& r = host_.root;
    if (file_size(r + "/rac2.iso") > 0 && !exists(r + "/isos/rac2.iso")) {
        make_folder(r + "/isos");
        rename((r + "/rac2.iso").c_str(), (r + "/isos/rac2.iso").c_str());
    }
    if (is_folder(r + "/assets/mrp") && !exists(r + "/games/rac2/assets")) {
        make_folder(r + "/games/rac2");
        rename((r + "/assets").c_str(), (r + "/games/rac2/assets").c_str());
    }
    if (!exists(r + "/data/rac2"))
        for (const char* f : {"memcard", "rac2-native", "shaders", "progress.json", "env.txt"})
            if (exists(r + "/data/" + f)) make_folder(r + "/data/rac2"), rename((r + "/data/" + f).c_str(), (r + "/data/rac2/" + f).c_str());
}

void App::load_games() {
    for (const Entry& e : list(host_.shipped + "/games")) {
        if (!ends(e.name, ".json")) continue;
        Json m = Json::parse(read_file(host_.shipped + "/games/" + e.name));
        if (!m["id"]) continue;
        Game g;
        g.id = m["id"].str();
        g.title = m["title"].str(g.id);
        g.kicker = m["kicker"].str();
        g.accent = hex(m["accent"].str("#FF8A1F"));
        g.manifest = std::move(m);
        games_.push_back(std::move(g));
    }
    std::stable_sort(games_.begin(), games_.end(), [](const Game& a, const Game& b) { return a.manifest["order"].num() < b.manifest["order"].num(); });
    if (games_.empty()) {  // (an app copied in part: said, not a crash)
        Game g;
        g.id = "none";
        g.title = "launcher/games ?";
        games_.push_back(std::move(g));
    }
}

int App::find_discs() {
    discs_.clear();
    if (!discs()) {  // (the games themselves: how many are ready)
        for (Game& g : games_) refresh(g);
        return static_cast<int>(std::count_if(games_.begin(), games_.end(), [](const Game& g) { return g.state == State::kReady; }));
    }
    std::vector<std::string> folders = {host_.root + "/isos", host_.root};
    for (const Game& g : games_) folders.push_back(host_.root + "/games/" + g.id);
    for (const std::string& f : folders)
        for (const Entry& e : list(f)) {
            Disc d;
            if (!e.folder && ends(lower(e.name), ".iso") && read_disc(f + "/" + e.name, d)) discs_.push_back(d);
        }
    for (Game& g : games_) refresh(g);
    return static_cast<int>(discs_.size());
}

void App::refresh(Game& g) {
    const Json& disc = g.manifest["disc"];
    g.disc = {};
    const bool program = file_size(host_.root + of(g, host_.console.program)) > 0;
    if (g.manifest["status"].str() != "available") g.state = State::kPlanned;
    else if (!discs()) {
        const std::string ports = std::string(" ") + host_.console.games + " ";
        g.state = program && file_size(data_of(g) + host_.console.installed) > 0 ? State::kReady : program || ports.find(" " + g.id + " ") != std::string::npos ? State::kNoDisc : State::kAbsent;
    } else if (!program) g.state = State::kAbsent;
    else {
        g.state = State::kNoDisc;
        for (const Disc& d : discs_) {
            bool ours = false, version = disc["versions"].items.empty();
            for (const Json& b : disc["boot"].items) ours = ours || b.str() == d.boot;
            for (const Json& v : disc["versions"].items) version = version || v.str() == d.version;
            if (!ours) continue;
            const State s = !version ? State::kOtherDisc : !d.whole ? State::kHalfDisc : State::kReady;
            if (g.state == State::kReady || (s != State::kReady && g.state != State::kNoDisc)) continue;
            g.state = s;
            g.disc = d;
        }
    }
    g.progress = Json::parse(read_file(data_of(g) + host_.console.progress, 1u << 20));
    // the planet reached, else the cover's
    const Json& planets = g.manifest["planets"];
    const Json* look = nullptr;
    for (const std::string& want : {g.progress["planet"].str(), g.manifest["coverPlanet"].str()})
        for (const Json& p : planets.items)
            if (look == nullptr && !want.empty() && p["id"].str() == want) look = &p;
    if (look == nullptr && !planets.items.empty()) look = &planets.items[0];
    if (g.state == State::kPlanned) look = nullptr;
    const std::string id = look != nullptr ? (*look)["id"].str() : "?";
    if (!g.planet || g.planet_id != id) g.planet = std::make_unique<Planet>(look != nullptr ? *look : Json{}), g.planet_id = id;
}

void App::load_prefs() {
    const Json p = Json::parse(read_file(own("/launcher.json"), 1u << 16));
    for (int i = 0; i < kLanguageCount; ++i)
        if (p["language"].str() == kLanguages[i]) language_ = i;
    for (std::size_t i = 0; i < games_.size(); ++i)
        if (p["game"].str() == games_[i].id) chosen_ = static_cast<int>(i);
    effects_ = std::clamp(static_cast<int>(p["sfxVolume"].num(80)), 0, 100);
    ambience_ = std::clamp(static_cast<int>(p["ambienceVolume"].num(60)), 0, 100);
    intro_on_ = p["intro"].num(1) != 0 ? 1 : 0;
    host_.volumes(effects_, ambience_);
}
void App::save_prefs() {
    write_file(own("/launcher.json"), std::string("{\"language\": \"") + kLanguages[language_] + "\", \"game\": \"" + game().id + "\", \"sfxVolume\": " + std::to_string(effects_) + ", \"ambienceVolume\": " + std::to_string(ambience_) + ", \"intro\": " + std::to_string(intro_on_) + "}\n");
}

std::string App::local(const Game& g, const std::string& english) const { return g.manifest["l10n"][kLanguages[language_]][english].str(english); }

std::string App::settings_file(const Game& g, const std::string& name) const {
    // (settings.ini: SDL's folder for the port, in the data folder; the others: the port's own folder, which is the data folder here)
    return name == "settings.ini" ? data_of(g) + "/" + g.manifest["project"].str(g.id) + "/settings.ini" : data_of(g) + host_.console.settings + name;
}

std::string App::of(const Game& g, const char* path) const { return place(path, g.id, g.manifest["project"].str(g.id)); }

// ---- what the buttons do ----
void App::select(int step) {
    const int n = static_cast<int>(games_.size()), to = std::clamp(chosen_ + step, 0, n - 1);
    if (to == chosen_) return;
    chosen_ = to;
    direction_ = step;
    host_.sound(Sfx::kCourse);
    enter_ = 0;
}

void App::play() {
    Game& g = game();
    if (g.state != State::kReady) {
        find_discs();  // (an image copied since)
        if (g.state != State::kReady) return host_.sound(Sfx::kError);
    }
    make_folder(data_of(g));
    std::string project = g.id;
    for (char& ch : project) ch = static_cast<char>(ch >= 'a' && ch <= 'z' ? ch - 32 : ch);
    if ((discs() && !write_file(data_of(g) + "/launch.txt", project + "_ISO=" + g.disc.path + "\n")) || !write_file(own("/running.txt"), g.id)) {
        toast(t(T::kFailed, host_.console.own), Sfx::kError);
        return;
    }
    save_prefs();
    starting_ = t(T::kStarting, g.title);
    start_in_ = 1.25f;
    host_.sound(Sfx::kLaunch);
}

void App::open_game(Page page) {
    Game& g = game();
    if (!opens(g)) return host_.sound(Sfx::kError);
    host_.sound(Sfx::kSelect);
    tabs_.clear();
    for (const Json& s : g.manifest["settings"].items) {
        if (!for_console(s, host_.console)) continue;
        const std::string group = s["page"].str();
        if (std::none_of(tabs_.begin(), tabs_.end(), [&](const Tab& x) { return x.group == group; })) tabs_.push_back({local(g, group), Page::kSettings, group});
    }
    if (tabs_.empty()) tabs_.push_back({t(T::kSettings), Page::kSettings, ""});
    tabs_.push_back({t(T::kCard), Page::kCard, ""});
    if (host_.console.log) tabs_.push_back({t(T::kLog), Page::kLog, ""});
    screen_ = Screen::kGame;
    for (std::size_t i = 0; i < tabs_.size(); ++i)
        if (tabs_[i].page == page) return open_tab(static_cast<int>(i));
}

void App::open_tab(int i) {
    tab_ = std::clamp(i, 0, static_cast<int>(tabs_.size()) - 1);
    row_ = 0;
    const Tab& tab = tabs_[static_cast<std::size_t>(tab_)];
    if (tab.page == Page::kSettings) load_settings(tab.group);
    if (tab.page == Page::kCard) load_backups();
    if (tab.page == Page::kLog) {
        log_.clear();
        const std::string s = read_end(log_of(game()), 200000);
        for (std::size_t at = 0; at < s.size();) {
            const std::size_t to = std::min(s.find('\n', at), s.size());
            log_.push_back(s.substr(at, to - at));
            at = to + 1;
        }
        scroll_ = std::max(0, static_cast<int>(log_.size()) - 21);
    }
}

void App::load_settings(const std::string& group) {
    settings_.clear();
    const Game& g = game();
    for (const Json& d : g.manifest["settings"].items) {
        if (!for_console(d, host_.console) || d["page"].str() != group) continue;
        Setting s;
        s.def = &d;
        s.key = d["key"].str();
        s.file = d["file"].str("settings.ini");
        s.value = static_cast<int>(d["default"].num());
        const std::string all = "\n" + read_file(settings_file(g, s.file), 1u << 20), want = "\n" + s.key + separator(g.manifest, s.file);
        if (const std::size_t at = all.find(want); at != std::string::npos) {
            std::string v = all.substr(at + want.size(), all.find_first_of("\r\n", at + want.size()) - at - want.size());
            for (int i = 0; i < static_cast<int>(d["values"].items.size()); ++i)
                if (stored(d, i) == v) s.value = i;
        }
        settings_.push_back(s);
    }
}

void App::save_setting(const Setting& s) {
    const Game& g = game();
    const std::string path = settings_file(g, s.file), sep = separator(g.manifest, s.file);
    std::string all = read_file(path, 1u << 20);
    if (!all.empty() && all.back() != '\n') all += '\n';
    const auto put = [&](const std::string& key, const std::string& value) {
        const std::string line = key + sep + value;
        const std::string in = "\n" + all, want = "\n" + key + sep;
        const std::size_t at = in.find(want);
        if (at == std::string::npos) all += line + "\n";
        else all.replace(at, in.find_first_of("\r\n", at + 1) - at - 1, line);
    };
    put(s.key, stored(*s.def, s.value));
    for (const auto& [k, v] : (*s.def)["also"].fields) put(k, v.str());
    make_folder(path.substr(0, path.rfind('/')));
    if (!write_file(path, all)) toast(t(T::kFailed, s.file), Sfx::kError);
}

void App::move_row(int step, int last) {
    const int to = std::clamp(row_ + step, 0, last);
    if (to != row_) host_.sound(Sfx::kMove);
    row_ = to;
}

void App::change(int step) {
    if (row_ >= static_cast<int>(settings_.size())) return;
    Setting& s = settings_[static_cast<std::size_t>(row_)];
    const int n = static_cast<int>((*s.def)["values"].items.size()), to = std::clamp(s.value + step, 0, n - 1);
    if (to == s.value) return;
    s.value = to;
    host_.sound(Sfx::kTick);
    save_setting(s);
}

std::string App::when_of(const std::string& f) const {
    if (f.size() < 15) return f;
    const std::string y = f.substr(0, 4), m = f.substr(4, 2), d = f.substr(6, 2), time = f.substr(9, 2) + ":" + f.substr(11, 2);
    return language_ == 1 ? y + "-" + m + "-" + d + " " + time : d + (language_ == 4 ? "." : "/") + m + (language_ == 4 ? "." : "/") + y + " " + time;
}

void App::load_backups() {
    backups_.clear();
    const std::function<int(const std::string&)> count = [&](const std::string& f) {
        int n = 0;
        for (const Entry& e : list(f)) n += e.folder ? count(f + "/" + e.name) : 1;
        return n;
    };
    has_card_ = count(card_of(game())) > 0;
    const std::string dir = backups_of(game());
    std::vector<Entry> all = list(dir);
    for (auto e = all.rbegin(); e != all.rend(); ++e)
        if (e->folder && e->name.size() > 16) backups_.push_back({e->name, when_of(e->name), e->name.substr(16) == "restore" ? t(T::kBeforeRestore) : t(T::kManual), count(dir + "/" + e->name)});
    row_ = std::min(row_, static_cast<int>(backups_.size()));
}

std::string App::backup(const std::string& why) {
    std::string error;
    const std::string to = backups_of(game()) + "/" + host_.stamp() + "-" + why;
    if (exists(to)) return "";
    if (copy_folder(card_of(game()), to, error) < 0) {
        remove_folder(to);
        return error.empty() ? "?" : error;
    }
    return "";
}

void App::ask(const std::string& question, std::function<void()> yes, const std::string& yes_text) {
    dialog_ = {};
    dialog_.open = true;
    dialog_.title = question;
    dialog_.act = std::move(yes);
    dialog_.yes = yes_text;
    host_.sound(Sfx::kSelect);
}

void App::update(unsigned b, float dt) {
    if (intro_) {
        if (intro_at_ < 0) intro_at_ = 0, host_.sound(Sfx::kIntro);
        else intro_at_ += dt;
        if (b != 0 && intro_at_ < Intro::kLeave) intro_at_ = Intro::kLeave + 0.2f, host_.hush();
        if (intro_at_ >= Intro::kSeconds) intro_.reset();
        if (intro_at_ < Intro::kLeave || b != 0) return;
    }
    // (what makes the next picture differ from the last one, but for the planet's turn: draw_changes)
    const std::string minute = host_.clock();
    if (b != 0 || intro_ || enter_ < 1 || start_in_ > 0 || (toast_left_ > 0 && toast_left_ - dt < 0.5f) || minute != minute_) changed_ = true;
    minute_ = minute;
    time_ += dt;
    enter_ = std::min(1.0f, enter_ + dt * 3.2f);
    toast_left_ -= dt;
    if (going_) return;  // (the game is on its way)
    if (start_in_ > 0) {
        if ((start_in_ -= dt) > 0) return;
        start_in_ = 0;
        const Game& g = game();
        const int r = host_.start(of(g, host_.console.program), {"--launcher"});
        if (r == Host::kStarted) {
            going_ = true;
            return;
        }
        remove(own("/running.txt").c_str());
        char code[24];
        std::snprintf(code, sizeof code, "0x%08x", static_cast<unsigned>(r));
        starting_.clear();
        toast(t(T::kStartFailed, code), Sfx::kError);
        return;
    }
    if (dialog_.open) {
        if (b & kCircle) dialog_.open = false, host_.sound(Sfx::kBack);
        else if (b & kCross) {
            dialog_.open = false;
            host_.sound(Sfx::kSelect);
            if (const auto act = dialog_.act) act();
        }
        return;
    }
    const int up = (b & kUp) ? 1 : 0, down = (b & kDown) ? 1 : 0;
    if (screen_ == Screen::kLibrary) {
        if (b & (kLeft | kL1)) select(-1);
        if (b & (kRight | kR1)) select(1);
        if (b & kCross) play();
        else if (b & kTriangle) open_game(Page::kSettings);
        else if (b & kSquare) open_game(Page::kCard);
        else if (b & kOptions) screen_ = Screen::kLauncher, row_ = 0, host_.sound(Sfx::kSelect);
        else if (b & kCircle) ask(t(T::kQuitAsk), [this] { save_prefs(), host_.quit(); }, t(T::kQuit));
        return;
    }
    if (screen_ == Screen::kLauncher) {
        const std::vector<T> rows = launcher_rows();
        move_row(down - up, static_cast<int>(rows.size()) - 1);
        const T row = rows[static_cast<std::size_t>(row_)];
        const int step = ((b & (kRight | kCross)) ? 1 : 0) - ((b & kLeft) ? 1 : 0);
        if (row == T::kLanguage && step != 0) {
            language_ = (language_ + kLanguageCount + step) % kLanguageCount;
            save_prefs();
            host_.sound(Sfx::kTick);
        }
        if ((row == T::kEffects || row == T::kAmbience) && step != 0 && !(b & kCross)) {
            int& v = row == T::kEffects ? effects_ : ambience_;
            v = std::clamp(v + 10 * step, 0, 100);
            host_.volumes(effects_, ambience_);
            save_prefs();
            host_.sound(row == T::kEffects ? Sfx::kSelect : Sfx::kTick);
        }
        if (row == T::kIntro && step != 0) {
            intro_on_ = 1 - intro_on_;
            save_prefs();
            host_.sound(Sfx::kTick);
        }
        if (row == T::kScan && (b & kCross)) toast(t(T::kScanned, std::to_string(find_discs())));
        if (b & kCircle) screen_ = Screen::kLibrary, host_.sound(Sfx::kBack);
        return;
    }
    if (b & kCircle) {
        host_.sound(Sfx::kBack);
        screen_ = Screen::kLibrary;
        return;
    }
    if (b & (kL1 | kR1)) {
        const int before = tab_;
        open_tab(tab_ + ((b & kR1) ? 1 : -1));
        if (tab_ != before) host_.sound(Sfx::kMove);
        return;
    }
    switch (tabs_[static_cast<std::size_t>(tab_)].page) {
        case Page::kSettings:
            move_row(down - up, std::max(0, static_cast<int>(settings_.size()) - 1));
            if (b & kLeft) change(-1);
            if (b & kRight) change(1);
            if ((b & kSquare) && !settings_.empty()) {
                for (Setting& s : settings_)
                    if (const int d = static_cast<int>((*s.def)["default"].num()); d != s.value) s.value = d, save_setting(s);
                toast(t(T::kResetDone));
            }
            break;
        case Page::kCard: {
            move_row(down - up, static_cast<int>(backups_.size()));
            if (row_ == 0) {
                if (!(b & kCross)) break;
                if (!has_card_) return toast(t(T::kNoCard), Sfx::kError);
                const std::string e = backup("manual");
                load_backups();
                toast(e.empty() ? t(T::kBackedUp) : t(T::kFailed, e), e.empty() ? Sfx::kDone : Sfx::kError);
                break;
            }
            const Backup k = backups_[static_cast<std::size_t>(row_ - 1)];
            const std::string dir = backups_of(game()) + "/" + k.folder;
            if (b & kCross)
                ask(t(T::kRestoreAsk, k.when), [this, dir] {
                    // (the backup copied beside the card first, so that a copy that fails changes nothing)
                    std::string e = has_card_ ? backup("restore") : "";
                    const std::string card = card_of(game()), part = card + ".new", old = card + ".old";
                    if (e.empty()) {
                        remove_folder(part), remove_folder(old);
                        if (copy_folder(dir, part, e) >= 0) {
                            const bool had = exists(card);
                            if (had && rename(card.c_str(), old.c_str()) != 0) e = "memcard";
                            else if (rename(part.c_str(), card.c_str()) != 0) {
                                e = "memcard";
                                if (had) rename(old.c_str(), card.c_str());
                            } else if (had) remove_folder(old);
                        }
                    }
                    load_backups();
                    toast(e.empty() ? t(T::kRestored) : t(T::kFailed, e), e.empty() ? Sfx::kDone : Sfx::kError);
                }, t(T::kRestore));
            else if (b & kSquare)
                ask(t(T::kDeleteAsk, k.when), [this, dir] {
                    const bool ok = remove_folder(dir);
                    load_backups();
                    toast(ok ? t(T::kDeleted) : t(T::kFailed, dir), ok ? Sfx::kDone : Sfx::kError);
                }, t(T::kDelete));
            break;
        }
        case Page::kLog:
            scroll_ = std::clamp(scroll_ + (down - up) * 3 + ((b & kRight) ? 18 : 0) - ((b & kLeft) ? 18 : 0), 0, std::max(0, static_cast<int>(log_.size()) - 21));
            break;
    }
}

// ---- the picture ----
std::vector<T> App::launcher_rows() const {
    if (!discs()) return {T::kLanguage, T::kEffects, T::kAmbience, T::kScan, T::kFolder};  // (no intro)
    return {T::kLanguage, T::kEffects, T::kAmbience, T::kIntro, T::kScan, T::kFolder};
}

void App::draw_background() {
    const Color in = hex("#12204A"), middle = hex("#070B1C");
    unsigned seed = 1;
    const auto random = [&] { return seed = seed * 1103515245u + 12345u, static_cast<float>(seed >> 16 & 0x7fff) / 32768.0f; };
    const int w = c_.img.w, h = c_.img.h;
    for (int y = 0; y < h; ++y)
        for (int x = 0; x < w; ++x) {
            const float d = std::hypot((static_cast<float>(x) / host_.scale - 1344) / 1500, (static_cast<float>(y) / host_.scale - 432) / 900);
            const Color c = d < 0.55f ? mix(in, middle, d / 0.55f) : mix(middle, kDark, (d - 0.55f) / 0.45f);
            const float n = random() - 0.5f;  // (no bands)
            const auto v = [n](std::uint8_t k) { return static_cast<std::uint32_t>(std::clamp(static_cast<float>(k) + n * 1.6f + 0.5f, 0.0f, 255.0f)); };
            c_.img.px[static_cast<std::size_t>(y * w + x)] = v(c.r) | v(c.g) << 8 | v(c.b) << 16 | 0xff000000u;
        }
    for (int x = 240; x < Canvas::kW; x += 240) c_.rect(static_cast<float>(x), 0, 1, Canvas::kH, kCyan.alpha(0.045f));
    for (int y = 240; y < Canvas::kH; y += 240) c_.rect(0, static_cast<float>(y), Canvas::kW, 1, kCyan.alpha(0.045f));
    for (int i = 0; i < 230; ++i) {
        const float x = random() * Canvas::kW, y = random() * Canvas::kH, s = random();
        c_.circle(x, y, 0.7f + s * s * 1.5f, mix(kText, kCyan, random() * 0.5f).alpha(0.15f + 0.6f * random()));
    }
    background_ = c_.img;
}

// The picture again where it changed: the whole of it, or the planet that turns, or nothing
const Image& App::draw_changes(Area& area) {
    area = {0, 0, c_.img.w, c_.img.h};
    if (changed_) return draw();
    if (screen_ != Screen::kLibrary || !starting_.empty()) return area = {}, c_.img;
    const int size = c_.dots(kPlanet + 2 * 40);  // (with its orbit)
    area = {c_.dots(kPlanetX - kPlanet / 2 - 40), c_.dots(kPlanetY - kPlanet / 2 - 40), size, size};
    c_.clip(area);
    if (dialog_.open || toast_left_ > 0) draw();
    else c_.copy(background_), draw_planet(1, 0);  // (nothing else is there)
    c_.whole();
    return c_.img;
}

const Image& App::draw() {
    changed_ = false;
    if (intro_ && intro_at_ < Intro::kLeave) return intro_->draw(*display_, std::max(intro_at_, 0.0f));
    c_.copy(background_);
    if (screen_ == Screen::kLibrary) draw_library();
    else if (screen_ == Screen::kGame) draw_game();
    else draw_launcher();
    draw_top();
    if (toast_left_ > 0) {
        const float a = std::min(1.0f, toast_left_ * 2), w = c_.width(*strong_, toast_, 28) + 64;
        c_.rect(960 - w / 2, 906, w, 64, hex("#16234A").alpha(a), 8);
        c_.frame(960 - w / 2, 906, w, 64, kCyan.alpha(0.6f * a), 8, 2);
        c_.center(*strong_, 960, 947, toast_, 28, kText.alpha(a));
    }
    if (dialog_.open) draw_dialog();
    if (!starting_.empty()) {
        c_.rect(0, 0, 1920, 1080, kDark.alpha(0.82f));
        c_.center(*display_, 960, 535, starting_, 52, kText);
        c_.center(*body_, 960, 600, t(T::kReturn), 28, kText2);
    }
    if (intro_) Intro::lay(c_.img, intro_->draw(*display_, intro_at_), Intro::left(intro_at_));
    return c_.img;
}

void App::draw_top() {
    c_.text(*display_, kLeftEdge, 82, "RAC NATIVE", 30, kText, 2);
    c_.text(*mono_, kLeftEdge + c_.width(*display_, "RAC NATIVE", 30, 2) + 18, 82, host_.console.name, 24, kCyan, 2);
    c_.right(*mono_, kRightEdge, 82, host_.clock(), 26, kText2);
}

float App::glyph(unsigned b, float x, float y) {
    const auto word = [&](const char* s) {
        const float w = std::max(46.0f, c_.width(*strong_, s, 20) + 24);
        c_.frame(x, y - 17, w, 34, kFaint, 10, 2);
        c_.center(*strong_, x + w / 2, y + 7, s, 20, kText2);
        return w;
    };
    const auto pad = [&](bool up, bool right) {
        const float m = x + 17;
        c_.rect(m - 5, y - 16, 10, 12, up ? kText : kFaint, 2), c_.rect(m - 5, y + 4, 10, 12, up ? kText : kFaint, 2);
        c_.rect(m - 16, y - 5, 12, 10, right ? kText : kFaint, 2), c_.rect(m + 4, y - 5, 12, 10, right ? kText : kFaint, 2);
        return 34.0f;
    };
    if (b == (kL1 | kR1)) {
        const float w = word(host_.console.nintendo ? "L" : "L1");
        x += w + 6;
        return w + 6 + word(host_.console.nintendo ? "R" : "R1");
    }
    if (b == kOptions) return word(host_.console.nintendo ? "+" : "OPTIONS");
    if (b == (kUp | kDown)) return pad(true, false);
    if (b == (kLeft | kRight)) return pad(false, true);
    const float cx = x + 18;
    c_.circle(cx, y, 18, hex("#0E1834"));
    c_.ring(cx, y, 17, 1.5f, kFaint);
    if (host_.console.nintendo) {
        c_.center(*strong_, cx, y + 8, b == kCross ? "A" : b == kCircle ? "B" : b == kSquare ? "Y" : "X", 23, kText);
        return 36;
    }
    if (b == kCross) {
        const Color c = hex("#8FB4FF");
        c_.line(cx - 7, y - 7, cx + 7, y + 7, 3, c), c_.line(cx + 7, y - 7, cx - 7, y + 7, 3, c);
    } else if (b == kCircle) {
        c_.ring(cx, y, 8, 3, hex("#FF7A8A"));
    } else if (b == kSquare) {
        c_.frame(cx - 8, y - 8, 16, 16, hex("#FF9AD8"), 1.5f, 3);
    } else if (b == kTriangle) {
        const Color c = hex("#3EE0C8");
        c_.line(cx, y - 9, cx + 8.5f, y + 6, 3, c), c_.line(cx + 8.5f, y + 6, cx - 8.5f, y + 6, 3, c), c_.line(cx - 8.5f, y + 6, cx, y - 9, 3, c);
    }
    return 36;
}

void App::draw_footer(const std::vector<std::pair<unsigned, std::string>>& hints) {
    c_.rect(0, 990, 1920, 90, {3, 6, 15, 225});
    c_.rect(0, 990, 1920, 1, kLine);
    float x = kLeftEdge;
    for (const auto& [b, s] : hints) {
        x += glyph(b, x, 1033) + 12;
        x += c_.text(*body_, x, 1042, s, 25, kText2) + 42;
    }
}

// The planet, its glow, its orbit and its name
void App::draw_planet(float ease, float slide) {
    Game& g = game();
    const bool planned = g.state == State::kPlanned;
    const float px = kPlanetX, py = kPlanetY, size = kPlanet;
    const Color glow = g.planet->glow();
    c_.ring(px + slide, py, size / 2 + 34, 2, kCyan.alpha(0.35f * ease), 60, time_ * 0.03f);
    c_.image(g.planet->draw(c_.dots(size), time_ / 60 + 0.1f), static_cast<int>(px + slide - size / 2), static_cast<int>(py - size / 2), ease);
    std::string place = g.progress["planet_name"].str();
    if (place.empty() && !planned)
        for (const Json& p : g.manifest["planets"].items)
            if (p["id"].str() == g.planet_id) place = p["name"].str();
    if (!planned) c_.right(*mono_, kRightEdge, 760, place, 24, glow.alpha(ease));
}

void App::draw_library() {
    Game& g = game();
    const float ease = 1 - (1 - enter_) * (1 - enter_) * (1 - enter_), slide = (1 - ease) * 60 * static_cast<float>(direction_);
    const bool planned = g.state == State::kPlanned;
    draw_planet(ease, slide);

    // the game
    const float x = kLeftEdge - slide * 0.6f;
    c_.text(*mono_, x, 262, local(g, g.kicker), 26, g.accent.alpha(ease), 2);
    float y = c_.wrap(*display_, x - 4, 360, 860, g.title, 92, kText.alpha(ease), 100, 2) - 36;
    struct Say {
        T state, more;
        Color tone;
        std::string value;
    };
    const std::string serial = g.manifest["disc"]["serial"].str() + (g.manifest["disc"]["versions"].items.empty() ? "" : " v" + g.manifest["disc"]["versions"].at(0).str());
    const std::string file = g.disc.path.substr(g.disc.path.rfind('/') + 1);
    const Say say = g.state == State::kReady ? Say{T::kReady, T::kCount, kOkay, ""}
                    : planned                ? Say{T::kPlanned, T::kPlannedText, kFaint, ""}
                    : g.state == State::kAbsent ? Say{T::kAbsent, T::kAbsentText, kFaint, ""}
                    : g.state == State::kNoDisc ? Say{T::kNoDisc, T::kNoDiscText, kWarn, serial}
                    : g.state == State::kHalfDisc ? Say{T::kHalfDisc, T::kHalfDiscText, kWarn, file}
                                                  : Say{T::kOtherDisc, T::kOtherDiscText, kBad, g.disc.version};
    c_.circle(x + 9, y - 10, 8, say.tone.alpha(ease));
    c_.text(*strong_, x + 32, y, t(say.state), 30, kText.alpha(ease));
    y += 58;
    if (say.more != T::kCount) y = c_.wrap(*body_, x, y, 800, t(say.more, say.value), 28, kText2.alpha(ease), 42, 4) + 12;
    if (g.progress["playtime_s"] || g.progress["planet_name"]) {
        const int minutes = static_cast<int>(g.progress["playtime_s"].num() / 60);
        const std::string time = (minutes >= 60 ? std::to_string(minutes / 60) + " " + t(T::kHoursMinutes) + " " : "") + std::to_string(minutes % 60) + " " + t(T::kMinutes);
        const int percent = static_cast<int>(g.progress["percent"].num());
        const std::pair<std::string, std::string> facts[] = {{t(T::kLast), g.progress["planet_name"].str("—")}, {t(T::kPlayed), time}, {t(T::kStory), std::to_string(percent) + "%"}};
        float fx = x;
        for (const auto& [k, v] : facts) {
            c_.text(*body_, fx, y, k, 22, kMuted.alpha(ease));
            c_.text(*strong_, fx, y + 38, v, 30, kText.alpha(ease));
            fx += std::max(c_.width(*body_, k, 22), c_.width(*strong_, v, 30)) + 56;
        }
        y += 84;
    }
    if (g.state == State::kReady) {
        const std::string s = t(T::kPlay);
        const float w = std::max(230.0f, c_.width(*display_, s, 34) + 130);
        c_.rect(x, y, w, 76, kAccent.alpha(ease), 8);
        c_.circle(x + 44, y + 38, 19, hex("#1A0E00").alpha(0.9f * ease));
        if (host_.console.nintendo) c_.center(*strong_, x + 44, y + 47, "A", 25, kAccent.alpha(ease));
        else c_.line(x + 37, y + 31, x + 51, y + 45, 3.4f, kAccent), c_.line(x + 51, y + 31, x + 37, y + 45, 3.4f, kAccent);
        c_.text(*display_, x + 82, y + 50, s, 34, hex("#1A0E00").alpha(ease));
    }

    // the route: every game a stop
    const int n = static_cast<int>(games_.size());
    const float step = (kRightEdge - kLeftEdge) / static_cast<float>(n);
    const auto at = [&](int i) { return kLeftEdge + step * (static_cast<float>(i) + 0.5f); };
    for (float lx = at(0); lx < at(n - 1); lx += 16) c_.circle(lx, 850, 1.6f, kLine2);
    for (int i = 0; i < n; ++i) {
        Game& o = games_[static_cast<std::size_t>(i)];
        const bool on = i == chosen_;
        c_.circle(at(i), 850, 44, kDark.alpha(0.92f));
        static std::vector<std::pair<std::string, Image>> small;  // (still: drawn once)
        const std::string key = o.id + ":" + o.planet_id;
        auto it = std::find_if(small.begin(), small.end(), [&](const auto& p) { return p.first == key; });
        if (it == small.end()) {
            Planet p(o.state == State::kPlanned ? Json{} : [&] {
                for (const Json& l : o.manifest["planets"].items)
                    if (l["id"].str() == o.planet_id) return l;
                return Json{};
            }());
            small.emplace_back(key, p.small(c_.dots(72), 0.1f));
            it = small.end() - 1;
        }
        c_.image(it->second, static_cast<int>(at(i)) - 36, 850 - 36, on ? 1 : 0.55f);
        if (on) c_.ring(at(i), 850, 46, 3, kAccent);
        c_.center(*strong_, at(i), 925, o.title, 25, on ? kText : kMuted);
        const T st = o.state == State::kReady ? T::kReady : o.state == State::kPlanned ? T::kPlanned : o.state == State::kAbsent ? T::kAbsent : T::kNoDisc;
        c_.center(*body_, at(i), 958, t(o.state == State::kHalfDisc ? T::kHalfDisc : o.state == State::kOtherDisc ? T::kOtherDisc : st), 21,
                  o.state == State::kReady ? kOkay : o.state == State::kPlanned || o.state == State::kAbsent ? kFaint : kWarn);
    }
    std::vector<std::pair<unsigned, std::string>> hints;
    if (g.state == State::kReady) hints.push_back({kCross, t(T::kPlay)});
    hints.push_back({kLeft | kRight, t(T::kGame)});
    if (opens(g)) hints.push_back({kTriangle, t(T::kSettings)}), hints.push_back({kSquare, t(T::kCard)});
    hints.push_back({kOptions, t(T::kPrefs)}), hints.push_back({kCircle, t(T::kQuit)});
    draw_footer(hints);
}

void App::draw_rows(int count, int chosen, float x, float y, float w, float row, const std::function<void(int, float, bool)>& one) {
    const int most = static_cast<int>((972 - y) / row), from = std::clamp(chosen - most / 2, 0, std::max(0, count - most));
    for (int i = from; i < std::min(count, from + most); ++i) {
        const float ry = y + static_cast<float>(i - from) * row;
        const bool on = i == chosen;
        c_.rect(x, ry, w, row - 8, on ? hex("#1A2850") : kPanel, 6);
        if (on) c_.frame(x, ry, w, row - 8, kAccent, 6, 2.5f);
        one(i, ry, on);
    }
    if (count > most) {  // (where in the list)
        const float all = static_cast<float>(most) * row - 8, h = all * static_cast<float>(most) / static_cast<float>(count);
        c_.rect(x + w + 14, y, 5, all, kLine, 2.5f);
        c_.rect(x + w + 14, y + (all - h) * static_cast<float>(from) / static_cast<float>(count - most), 5, h, kFaint, 2.5f);
    }
}

void App::draw_game() {
    const Game& g = game();
    c_.text(*mono_, kLeftEdge, 158, local(g, g.kicker), 22, g.accent, 2);
    c_.text(*display_, kLeftEdge - 2, 216, g.title, 52, kText);
    float x = kLeftEdge;
    for (std::size_t i = 0; i < tabs_.size(); ++i) {
        const bool on = static_cast<int>(i) == tab_;
        const float w = c_.text(*strong_, x, 284, tabs_[i].name, 28, on ? kText : kMuted);
        if (on) c_.rect(x, 300, w, 4, kAccent, 2);
        x += w + 52;
    }
    c_.rect(kLeftEdge, 312, kRightEdge - kLeftEdge, 1, kLine2);
    const float top = 336, w = 1060, side = kLeftEdge + w + 60;
    const Page page = tabs_[static_cast<std::size_t>(tab_)].page;
    if (page == Page::kSettings) {
        if (settings_.empty()) {
            c_.text(*strong_, kLeftEdge, 400, t(T::kNoSettings), 32, kText);
            c_.text(*body_, kLeftEdge, 448, t(T::kNoSettingsText), 28, kText2);
            return draw_footer({{kL1 | kR1, t(T::kPage)}, {kCircle, t(T::kBack)}});
        }
        draw_rows(static_cast<int>(settings_.size()), row_, kLeftEdge, top, w, 70, [&](int i, float y, bool on) {
            const Setting& s = settings_[static_cast<std::size_t>(i)];
            const Json& values = (*s.def)["values"];
            const std::string v = local(g, values.at(static_cast<std::size_t>(s.value)).str());
            c_.text(*strong_, kLeftEdge + 26, y + 40, local(g, (*s.def)["label"].str()), 27, kText);
            const float right = kLeftEdge + w - 30;
            const auto arrow = [&](float ax, float d, bool can) {
                const Color c = !on ? kLine2.alpha(0) : can ? kAccent : kLine2;
                c_.line(ax - 5 * d, y + 22, ax + 5 * d, y + 31, 3.2f, c), c_.line(ax + 5 * d, y + 31, ax - 5 * d, y + 40, 3.2f, c);
            };
            arrow(right, 1, s.value + 1 < static_cast<int>(values.items.size()));
            c_.right(*body_, right - 28, y + 40, v, 27, on ? kText : kText2);
            arrow(right - 28 - c_.width(*body_, v, 27) - 26, -1, s.value > 0);
        });
        const Json& def = *settings_[static_cast<std::size_t>(row_)].def;
        const float hw = kRightEdge - side;
        const float y = c_.wrap(*strong_, side, top + 34, hw, local(g, def["label"].str()), 32, kText, 44);
        c_.wrap(*body_, side, y + 12, hw, local(g, def["help"].str()), 27, kText2, 41, 11);
        draw_footer({{kUp | kDown, t(T::kSettings)}, {kLeft | kRight, t(T::kChange)}, {kSquare, t(T::kReset)}, {kL1 | kR1, t(T::kPage)}, {kCircle, t(T::kBack)}});
    } else if (page == Page::kCard) {
        draw_rows(static_cast<int>(backups_.size()) + 1, row_, kLeftEdge, top, w, 84, [&](int i, float y, bool) {
            if (i == 0) {
                c_.text(*strong_, kLeftEdge + 26, y + 47, t(T::kBackupNow), 28, has_card_ ? kText : kFaint);
                return;
            }
            const Backup& k = backups_[static_cast<std::size_t>(i - 1)];
            c_.text(*strong_, kLeftEdge + 26, y + 47, k.when, 28, kText);
            c_.text(*body_, kLeftEdge + 380, y + 47, k.why, 26, kText2);
            c_.right(*body_, kLeftEdge + w - 30, y + 47, std::to_string(k.files) + " " + t(T::kFiles), 26, kMuted);
        });
        const float hw = kRightEdge - side;
        float y = c_.wrap(*strong_, side, top + 34, hw, t(T::kCard), 32, kText, 44);
        y = c_.wrap(*body_, side, y + 12, hw, has_card_ ? t(T::kBackupNowText) : t(T::kNoCard), 27, kText2, 41);
        if (backups_.empty()) c_.wrap(*body_, side, y + 20, hw, t(T::kNoBackups), 27, kMuted, 41);
        if (row_ == 0) draw_footer({{kCross, t(T::kBackupNow)}, {kUp | kDown, t(T::kBackups)}, {kL1 | kR1, t(T::kPage)}, {kCircle, t(T::kBack)}});
        else draw_footer({{kCross, t(T::kRestore)}, {kSquare, t(T::kDelete)}, {kUp | kDown, t(T::kBackups)}, {kL1 | kR1, t(T::kPage)}, {kCircle, t(T::kBack)}});
    } else {
        c_.rect(kLeftEdge, top, kRightEdge - kLeftEdge, 636, {5, 9, 22, 235}, 6);
        c_.frame(kLeftEdge, top, kRightEdge - kLeftEdge, 636, kLine, 6, 1.5f);
        if (log_.empty()) c_.text(*body_, kLeftEdge + 30, top + 56, t(T::kNoLog), 28, kText2);
        for (int i = 0; i < 21 && scroll_ + i < static_cast<int>(log_.size()); ++i) {
            const std::string& s = log_[static_cast<std::size_t>(scroll_ + i)];
            const bool bad = s.rfind("STOPPED", 0) == 0 || s.find("rror") != std::string::npos || s.find("failed") != std::string::npos;
            c_.text(*mono_, kLeftEdge + 26, top + 38 + static_cast<float>(i) * 29, c_.fit(*mono_, s, 20, kRightEdge - kLeftEdge - 52), 20, bad ? kWarn : kText2);
        }
        draw_footer({{kUp | kDown, t(T::kScroll)}, {kL1 | kR1, t(T::kPage)}, {kCircle, t(T::kBack)}});
    }
}

void App::draw_launcher() {
    c_.text(*display_, kLeftEdge - 2, 216, t(T::kPrefs), 52, kText);
    c_.rect(kLeftEdge, 262, kRightEdge - kLeftEdge, 1, kLine2);
    const float top = 296, w = 1060, side = kLeftEdge + w + 60, hw = kRightEdge - side;
    const std::vector<T> rows = launcher_rows();
    const T chosen = rows[static_cast<std::size_t>(row_)];
    draw_rows(static_cast<int>(rows.size()), row_, kLeftEdge, top, w, 84, [&](int i, float y, bool on) {
        const T r = rows[static_cast<std::size_t>(i)];
        c_.text(*strong_, kLeftEdge + 26, y + 47, t(r), 28, kText);
        const std::string v = r == T::kLanguage ? kLanguageNames[language_] : r == T::kEffects ? std::to_string(effects_) + "%" : r == T::kAmbience ? std::to_string(ambience_) + "%" : r == T::kIntro ? t(intro_on_ != 0 ? T::kOn : T::kOff)
                              : r == T::kScan ? (discs() ? std::to_string(discs_.size()) : "") : std::string(discs() ? "data/" : host_.console.own + 1);
        c_.right(*body_, kLeftEdge + w - 30, y + 47, v, 27, on ? kText : kText2);
    });
    float y = c_.wrap(*strong_, side, top + 34, hw, t(chosen), 32, kText, 44);
    y = c_.wrap(*body_, side, y + 12, hw, t(static_cast<T>(static_cast<int>(chosen) + 1)), 27, kText2, 41) + 14;  // (its text comes after it in the table)
    if (chosen == T::kScan)
        for (const Disc& d : discs_) {
            c_.text(*mono_, side, y, c_.fit(*mono_, d.boot + (d.version.empty() ? "" : " v" + d.version), 21, hw), 21, kText2);
            c_.text(*mono_, side, y + 28, c_.fit(*mono_, d.path.substr(d.path.rfind('/') + 1), 19, hw), 19, kMuted);
            y += 70;
        }
    c_.text(*mono_, kLeftEdge, 950, t(T::kVersion) + " " + host_.version, 21, kFaint);
    std::vector<std::pair<unsigned, std::string>> hints = {{kUp | kDown, t(T::kPrefs)}};
    if (chosen != T::kScan && chosen != T::kFolder) hints.push_back({kLeft | kRight, t(T::kChange)});
    if (chosen == T::kScan) hints.push_back({kCross, t(T::kScan)});
    hints.push_back({kCircle, t(T::kBack)});
    draw_footer(hints);
}

void App::draw_dialog() {
    c_.rect(0, 0, 1920, 1080, kDark.alpha(0.72f));
    const float w = dialog_.lines.empty() ? 900 : 1300, x = 960 - w / 2, h = dialog_.lines.empty() ? 330 : 560, y = 540 - h / 2;
    c_.rect(x, y, w, h, hex("#0C1426"), 12);
    c_.frame(x, y, w, h, kLine2, 12, 2);
    float ty = c_.wrap(*strong_, x + 50, y + 82, w - 100, dialog_.title, 34, kText, 48, 3);
    if (!dialog_.body.empty()) ty = c_.wrap(*body_, x + 50, ty + 4, w - 100, dialog_.body, 26, kText2, 38);
    ty += 8;
    for (const std::string& s : dialog_.lines) c_.text(*mono_, x + 50, ty, c_.fit(*mono_, s, 20, w - 100), 20, s.rfind("STOPPED", 0) == 0 ? kWarn : kMuted), ty += 30;
    float fx = x + 50;
    fx += glyph(kCross, fx, y + h - 58) + 12;
    fx += c_.text(*strong_, fx, y + h - 49, dialog_.yes.empty() ? t(T::kOk) : dialog_.yes, 27, kText) + 46;
    fx += glyph(kCircle, fx, y + h - 58) + 12;
    c_.text(*strong_, fx, y + h - 49, dialog_.lines.empty() ? t(T::kCancel) : t(T::kClose), 27, kText2);
}

}  // namespace launcher
