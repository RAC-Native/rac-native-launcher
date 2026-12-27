#pragma once
// ps5/src/app.h: the launcher: the games, their settings, memory cards and logs, its screens. It knows no console: main_ps5.cpp gives
// it the pad and shows its picture, tests/host.cpp drives it on a computer.
#include "canvas.h"
#include "files.h"
#include "intro.h"
#include "json.h"
#include "planet.h"
#include "sound.h"
#include "texts.h"

#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace launcher {

enum Button : unsigned {
    kUp = 1, kDown = 2, kLeft = 4, kRight = 8,
    kCross = 16, kCircle = 32, kSquare = 64, kTriangle = 128,
    kL1 = 256, kR1 = 512, kOptions = 1024
};

struct Host {
    std::string root;  // the app's folder: launcher/ (fonts, manifests), games/<id>/<id>.bin, isos/, data/
    std::function<int(const std::string& program, const std::vector<std::string>& args)> start;  // (returns only when refused)
    std::function<void()> quit;
    std::function<void(Sfx)> sound = [](Sfx) {};
    std::function<void()> hush = [] {};  // the intro's sounds cut
    std::function<void(int, int)> volumes = [](int, int) {};  // the effects', the ambience's: 0 to 100
    std::function<std::string()> clock;  // "HH:MM"
    std::function<std::string()> stamp;  // "YYYYMMDD-HHMMSS"
    int language = 1;                    // the console's, among kLanguages
    std::string version;
};

class App {
public:
    // args: what the program was started with (a game that ended: --from=<id> --status=<n>)
    App(Host host, const std::vector<std::string>& args);
    void update(unsigned pressed, float dt);  // (the buttons pressed since the last call, a held direction repeated)
    const Image& draw();

private:
    enum class State { kReady, kPlanned, kAbsent, kNoDisc, kHalfDisc, kOtherDisc };
    struct Game {
        std::string id, title, kicker;
        Color accent;
        Json manifest;
        State state = State::kPlanned;
        Disc disc;
        Json progress;
        std::unique_ptr<Planet> planet;
        std::string planet_id;
    };
    struct Setting {
        const Json* def = nullptr;
        std::string file, key;
        int value = 0;
    };
    struct Backup {
        std::string folder, when, why;
        int files = 0;
    };
    enum class Screen { kLibrary, kGame, kLauncher };
    enum class Page { kSettings, kCard, kLog };
    struct Tab {
        std::string name;
        Page page;
        std::string group;  // (kSettings: the manifest's page)
    };

    std::string t(T key, const std::string& value = {}) const { return text(key, language_, value); }
    std::string local(const Game& g, const std::string& english) const;  // (the manifest's l10n)
    Game& game() { return games_[static_cast<std::size_t>(chosen_)]; }
    std::string data_of(const Game& g) const { return host_.root + "/data/" + g.id; }
    std::string card_of(const Game& g) const { return data_of(g) + "/memcard"; }
    std::string log_of(const Game& g) const { return data_of(g) + "/game.txt"; }
    std::string settings_file(const Game& g, const std::string& name) const;

    void old_layout();
    void load_games();
    int find_discs();
    void refresh(Game& g);
    void load_prefs();
    void save_prefs();
    void select(int step);
    void play();
    void open_game(Page page);
    void open_tab(int i);
    void load_settings(const std::string& group);
    void move_row(int step, int last);
    void change(int step);
    void save_setting(const Setting& s);
    void load_backups();
    std::string backup(const std::string& why);  // (an error, or nothing)
    void ask(const std::string& question, std::function<void()> yes, const std::string& yes_text = {});
    void toast(const std::string& s, Sfx sound = Sfx::kDone) { toast_ = s, toast_left_ = 3.5f, host_.sound(sound); }
    std::string when_of(const std::string& folder) const;

    void draw_background();
    void draw_top();
    void draw_library();
    void draw_game();
    void draw_launcher();
    void draw_rows(int count, int chosen, float x, float y, float w, float row, const std::function<void(int, float, bool)>& one);
    void draw_footer(const std::vector<std::pair<unsigned, std::string>>& hints);
    float glyph(unsigned button, float x, float y);  // (its width)
    void draw_dialog();

    Host host_;
    int language_ = 1, effects_ = 80, ambience_ = 60, intro_on_ = 1;
    std::unique_ptr<Font> display_, body_, strong_, mono_;
    std::vector<Game> games_;
    std::vector<Disc> discs_;
    int chosen_ = 0;
    Screen screen_ = Screen::kLibrary;
    std::vector<Tab> tabs_;
    int tab_ = 0, row_ = 0;
    std::vector<Setting> settings_;
    std::vector<Backup> backups_;
    bool has_card_ = false;
    std::vector<std::string> log_;
    int scroll_ = 0;

    struct Dialog {
        std::string title, body, yes;
        std::vector<std::string> lines;
        std::function<void()> act;
        bool open = false;
        bool only_close = false;
    } dialog_;
    std::string toast_;
    float toast_left_ = 0;
    std::string starting_;
    float start_in_ = 0;  // (seconds before the game is started: the picture that says so, the engines' sound)

    std::unique_ptr<Intro> intro_;  // (null: over, or not wanted)
    float intro_at_ = -1;           // (its first picture not shown yet)
    Canvas c_;
    Image background_;
    float time_ = 0, enter_ = 0;
    int direction_ = 1;
};

}  // namespace launcher
