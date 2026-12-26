#pragma once
// ps5/src/json.h: the launcher's manifests (games/<id>.json) and the games' progress.json read: a small JSON reader. A text that is
// not JSON gives a null value.
#include <cstdlib>
#include <map>
#include <string>
#include <string_view>
#include <vector>

namespace launcher {

struct Json {
    enum Kind { kNull, kBool, kNumber, kString, kArray, kObject } kind = kNull;
    double number = 0;  // (a bool too: 0 or 1)
    std::string text;
    std::vector<Json> items;
    std::map<std::string, Json> fields;

    const Json& operator[](const std::string& key) const {
        static const Json none;
        const auto it = fields.find(key);
        return it == fields.end() ? none : it->second;
    }
    const Json& at(std::size_t i) const {
        static const Json none;
        return i < items.size() ? items[i] : none;
    }
    explicit operator bool() const { return kind != kNull; }
    std::string str(const std::string& other = {}) const { return kind == kString ? text : other; }
    double num(double other = 0) const { return kind == kNumber || kind == kBool ? number : other; }

    static Json parse(std::string_view s) {
        Reader r{s, 0, true, 0};
        Json v = r.value();
        r.space();
        return r.ok && r.at == s.size() ? v : Json{};
    }

private:
    struct Reader {
        std::string_view s;
        std::size_t at;
        bool ok;
        int depth;
        void space() {
            while (at < s.size() && (s[at] == ' ' || s[at] == '\n' || s[at] == '\r' || s[at] == '\t')) ++at;
        }
        bool take(char c) {
            space();
            if (at < s.size() && s[at] == c) return ++at, true;
            return false;
        }
        bool word(std::string_view w) {
            if (s.substr(at, w.size()) != w) return false;
            at += w.size();
            return true;
        }
        void utf8(unsigned c, std::string& out) {
            if (c < 0x80) out += static_cast<char>(c);
            else if (c < 0x800) out += static_cast<char>(0xc0 | c >> 6), out += static_cast<char>(0x80 | (c & 63));
            else if (c < 0x10000) out += static_cast<char>(0xe0 | c >> 12), out += static_cast<char>(0x80 | (c >> 6 & 63)), out += static_cast<char>(0x80 | (c & 63));
            else out += static_cast<char>(0xf0 | c >> 18), out += static_cast<char>(0x80 | (c >> 12 & 63)), out += static_cast<char>(0x80 | (c >> 6 & 63)), out += static_cast<char>(0x80 | (c & 63));
        }
        unsigned hex4() {
            unsigned v = 0;
            for (int i = 0; i < 4; ++i) {
                const char c = at < s.size() ? s[at++] : 'x';
                const int d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
                if (d < 0) ok = false;
                v = v * 16 + static_cast<unsigned>(d & 15);
            }
            return v;
        }
        std::string string() {
            std::string out;
            while (ok) {
                if (at >= s.size()) return ok = false, out;
                const char c = s[at++];
                if (c == '"') return out;
                if (c != '\\') {
                    out += c;
                    continue;
                }
                const char e = at < s.size() ? s[at++] : 0;
                switch (e) {
                    case 'n': out += '\n'; break;
                    case 't': out += '\t'; break;
                    case 'r': out += '\r'; break;
                    case 'b': out += '\b'; break;
                    case 'f': out += '\f'; break;
                    case '"': case '\\': case '/': out += e; break;
                    case 'u': {
                        unsigned v = hex4();
                        if (v >= 0xd800 && v < 0xdc00 && s.substr(at, 2) == "\\u") {
                            at += 2;
                            v = 0x10000 + ((v - 0xd800) << 10) + (hex4() - 0xdc00);
                        }
                        utf8(v, out);
                        break;
                    }
                    default: ok = false;
                }
            }
            return out;
        }
        Json value() {
            Json v;
            space();
            if (!ok || at >= s.size() || depth > 32) return ok = false, v;
            const char c = s[at];
            if (c == '{') {
                ++at, ++depth;
                v.kind = kObject;
                if (!take('}')) do {
                        if (!take('"')) return ok = false, v;
                        std::string key = string();
                        if (!take(':')) return ok = false, v;
                        v.fields[key] = value();
                    } while (ok && take(','));
                else return --depth, v;
                if (!take('}')) ok = false;
                --depth;
            } else if (c == '[') {
                ++at, ++depth;
                v.kind = kArray;
                if (!take(']')) do v.items.push_back(value());
                    while (ok && take(','));
                else return --depth, v;
                if (!take(']')) ok = false;
                --depth;
            } else if (c == '"') {
                ++at;
                v.kind = kString;
                v.text = string();
            } else if (word("true")) v.kind = kBool, v.number = 1;
            else if (word("false")) v.kind = kBool;
            else if (word("null")) {
            } else {
                const std::string n(s.substr(at, 32));
                char* end = nullptr;
                v.kind = kNumber;
                v.number = std::strtod(n.c_str(), &end);
                if (end == n.c_str()) ok = false;
                at += static_cast<std::size_t>(end - n.c_str());
            }
            return v;
        }
    };
};

}  // namespace launcher
