#pragma once
// ps5/src/files.h: the launcher's files: read and written whole, folders listed and copied, a disc image's name read. POSIX.
#include <cstdint>
#include <string>
#include <vector>

namespace launcher {

struct Entry {
    std::string name;
    bool folder = false;
};
bool exists(const std::string& path);
bool is_folder(const std::string& path);
std::int64_t file_size(const std::string& path);  // (-1: none)
std::string read_file(const std::string& path, std::size_t most = 64u << 20);
std::string read_end(const std::string& path, std::size_t most);  // (the file's last bytes)
bool write_file(const std::string& path, const std::string& data);  // (beside it, then renamed over it)
void make_folder(const std::string& path);                          // (and those above it)
std::vector<Entry> list(const std::string& folder);                 // (by name)
int copy_folder(const std::string& from, const std::string& to, std::string& error);  // (the files copied; -1: failed)
bool remove_folder(const std::string& path);

// A PS2 disc image: the program its SYSTEM.CNF starts (SCUS_972.68), its version, and whether the file is as long as the disc
struct Disc {
    std::string path, boot, version;
    bool whole = false;
};
bool read_disc(const std::string& path, Disc& disc);

}  // namespace launcher
