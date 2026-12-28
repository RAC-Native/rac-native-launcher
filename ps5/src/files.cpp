// ps5/src/files.cpp: files.h's functions.
#include "files.h"

#include <dirent.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

#include <algorithm>
#include <cerrno>
#include <cstdio>
#include <cstring>
#include <vector>

namespace launcher {

bool exists(const std::string& path) {
    struct stat st {};
    return stat(path.c_str(), &st) == 0;
}
bool is_folder(const std::string& path) {
    struct stat st {};
    return stat(path.c_str(), &st) == 0 && S_ISDIR(st.st_mode);
}
std::int64_t file_size(const std::string& path) {
    struct stat st {};
    return stat(path.c_str(), &st) == 0 && S_ISREG(st.st_mode) ? static_cast<std::int64_t>(st.st_size) : -1;
}

namespace {
// Defined on a console whose disk does not rename over a file that is there (the Wii U's SD card): the old one is put aside first, and
// a file that is missing because the program was stopped between the two is found there
#ifdef LAUNCHER_RENAME_ASIDE
constexpr bool kAside = true;
#else
constexpr bool kAside = false;
#endif
std::string aside(const std::string& path) { return path + ".old"; }

std::string read_from(const std::string& path, std::int64_t from, std::size_t most) {
    std::string out;
    const int fd = open(path.c_str(), O_RDONLY);
    if (fd < 0) return out;
    if (from > 0 && lseek(fd, static_cast<off_t>(from), SEEK_SET) < 0) return close(fd), out;
    std::vector<char> buf(std::min<std::size_t>(most, 65536));
    while (out.size() < most) {
        const ssize_t n = read(fd, buf.data(), std::min(buf.size(), most - out.size()));
        if (n <= 0) break;
        out.append(buf.data(), static_cast<std::size_t>(n));
    }
    close(fd);
    return out;
}
}  // namespace

std::string read_file(const std::string& path, std::size_t most) {
    return read_from(kAside && !exists(path) && exists(aside(path)) ? aside(path) : path, 0, most);
}
std::string read_end(const std::string& path, std::size_t most) {
    return read_from(path, std::max<std::int64_t>(0, file_size(path) - static_cast<std::int64_t>(most)), most);
}

bool write_file(const std::string& path, const std::string& data) {
    const std::string part = path + ".new";
    const int fd = open(part.c_str(), O_WRONLY | O_CREAT | O_TRUNC, 0777);
    if (fd < 0) return false;
    std::size_t at = 0;
    while (at < data.size()) {
        const ssize_t n = write(fd, data.data() + at, data.size() - at);
        if (n <= 0) break;
        at += static_cast<std::size_t>(n);
    }
    bool ok = at == data.size() && fsync(fd) == 0;
    ok = close(fd) == 0 && ok;
    chmod(part.c_str(), 0777);  // (FTP reads and writes it)
    if (ok && kAside && exists(path)) {
        const std::string old = aside(path);
        unlink(old.c_str());
        if (rename(path.c_str(), old.c_str()) == 0) {
            if (rename(part.c_str(), path.c_str()) == 0) return unlink(old.c_str()), true;
            rename(old.c_str(), path.c_str());
        }
        ok = false;
    }
    if (ok && rename(part.c_str(), path.c_str()) == 0) return true;
    unlink(part.c_str());
    return false;
}

void make_folder(const std::string& path) {
    for (std::size_t at = 1; at != std::string::npos;) {
        at = path.find('/', at);
        const std::string p = path.substr(0, at);
        if (mkdir(p.c_str(), 0777) == 0) chmod(p.c_str(), 0777);
        if (at != std::string::npos) ++at;
    }
}

std::vector<Entry> list(const std::string& folder) {
    std::vector<Entry> out;
    DIR* d = opendir(folder.c_str());
    if (d == nullptr) return out;
    while (const dirent* e = readdir(d)) {
        const std::string name = e->d_name;
        if (name != "." && name != "..") out.push_back({name, is_folder(folder + "/" + name)});
    }
    closedir(d);
    std::sort(out.begin(), out.end(), [](const Entry& a, const Entry& b) { return a.name < b.name; });
    return out;
}

int copy_folder(const std::string& from, const std::string& to, std::string& error) {
    make_folder(to);
    int files = 0;
    for (const Entry& e : list(from)) {
        const std::string a = from + "/" + e.name, b = to + "/" + e.name;
        if (e.folder) {
            const int n = copy_folder(a, b, error);
            if (n < 0) return -1;
            files += n;
            continue;
        }
        const std::int64_t size = file_size(a);
        const std::string data = read_file(a, 256u << 20);
        if (size < 0 || static_cast<std::int64_t>(data.size()) != size || !write_file(b, data)) {
            error = e.name + " (" + std::strerror(errno) + ")";
            return -1;
        }
        ++files;
    }
    return files;
}

bool remove_folder(const std::string& path) {
    bool ok = true;
    for (const Entry& e : list(path)) {
        const std::string p = path + "/" + e.name;
        ok = (e.folder ? remove_folder(p) : unlink(p.c_str()) == 0) && ok;
    }
    return rmdir(path.c_str()) == 0 && ok;
}

bool read_disc(const std::string& path, Disc& disc) {
    const auto u32 = [](const std::string& s, std::size_t at) {
        std::uint32_t v = 0;
        for (int i = 3; i >= 0; --i) v = v << 8 | static_cast<unsigned char>(s[at + static_cast<std::size_t>(i)]);
        return v;
    };
    const std::string volume = read_from(path, 16 * 2048, 2048);
    if (volume.size() != 2048 || volume.compare(1, 5, "CD001") != 0) return false;
    disc.path = path;
    disc.whole = file_size(path) >= static_cast<std::int64_t>(u32(volume, 80)) * 2048;
    const std::string root = read_from(path, static_cast<std::int64_t>(u32(volume, 158)) * 2048, std::min<std::size_t>(u32(volume, 166), 1u << 20));
    for (std::size_t at = 0; at + 34 < root.size();) {
        const std::size_t len = static_cast<unsigned char>(root[at]);
        if (len == 0) {  // (the records do not cross a sector)
            at = (at / 2048 + 1) * 2048;
            continue;
        }
        if (at + len > root.size()) break;
        const std::size_t n = std::min<std::size_t>(static_cast<unsigned char>(root[at + 32]), len - 33);
        if (root.compare(at + 33, std::min<std::size_t>(n, 10), "SYSTEM.CNF") == 0) {
            const std::string cnf = read_from(path, static_cast<std::int64_t>(u32(root, at + 2)) * 2048, std::min<std::size_t>(u32(root, at + 10), 4096));
            const std::size_t boot = cnf.find("BOOT2"), slash = cnf.find('\\', boot == std::string::npos ? 0 : boot);
            if (boot != std::string::npos && slash != std::string::npos) disc.boot = cnf.substr(slash + 1, cnf.find_first_of(";\r\n", slash) - slash - 1);
            if (const std::size_t ver = cnf.find("VER"); ver != std::string::npos) {
                const std::size_t from = cnf.find_first_of("0123456789", ver);
                if (from != std::string::npos) disc.version = cnf.substr(from, cnf.find_first_not_of("0123456789.", from) - from);
            }
            return !disc.boot.empty();
        }
        at += len;
    }
    return false;
}

}  // namespace launcher
