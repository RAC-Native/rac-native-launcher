#!/usr/bin/env python3
"""What the console launchers take from the desktop launcher, as a C++ header: shared.py <the repository> <shared.h> [--strict]

- the languages and the texts: src/shared/i18n.ts, read as it is. ps5/texts.json has one row for each text of the consoles: a key of
  i18n.ts ("kQuit": "prefs.quitLauncher"), or a text of their own in every language. {name} in a desktop text becomes {0};
- the colours: the hexadecimal ones in styles.css's :root;
- the manifests (games/*.json) are used as they are: what a newer one says that this launcher does not know is told here, and with
  --strict it is an error.
"""
import json, pathlib, re, sys

# A setting's fields: read by app.cpp, or of no use on a console (the desktop's setup, updates and start)
READ = {"key", "label", "help", "page", "file", "values", "stored", "first", "default", "also", "platforms"}
UNUSED = {"branch", "line", "releases", "runArgs", "setupArgs", "updateArgs", "vars"}


def stop(why):
    sys.exit(f"shared.py: {why}")


def desktop_texts(file):
    """i18n.ts's languages ([(id, name)], in its order) and texts ({language: {key: text}})"""
    s = file.read_text(encoding="utf-8")
    names = re.findall(r"\{ id: '(\w+)', name: '([^']+)' \}", s)
    if not names:
        stop(f"no languages found in {file}: has its form changed?")
    texts = {}
    for id, _ in names:
        block = re.search(rf"^const {id}(?:: Dict)? = \{{\n(.*?)^\}}", s, re.S | re.M)
        if not block:
            stop(f"no texts for {id} in {file}: has its form changed?")
        texts[id] = {}
        for m in re.finditer(r"""'([\w.]+)':\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")""", block[1]):
            said = m[2] if m[2] is not None else m[3]
            texts[id][m[1]] = re.sub(r"\\(u[0-9a-fA-F]{4}|.)", lambda e: chr(int(e[1][1:], 16)) if len(e[1]) > 1 else {"n": "\n", "t": "\t"}.get(e[1], e[1]), said)
    return names, texts


def rows(repo, languages, desktop):
    for name, row in json.loads((repo / "ps5/texts.json").read_text(encoding="utf-8")).items():
        if isinstance(row, str):
            missing = [l for l in languages if row not in desktop[l]]
            if missing:
                stop(f"{name}: i18n.ts has no {row} in {', '.join(missing)}")
            row = {l: desktop[l][row] for l in languages}
            if any(len(set(re.findall(r"\{\w+\}", v))) > 1 for v in row.values()):
                stop(f"{name}: a text here takes one value at most")
            row = {l: re.sub(r"\{\w+\}", "{0}", v) for l, v in row.items()}
        elif set(row) != set(languages):
            stop(f"{name}: its languages are {', '.join(row)}, the launcher's {', '.join(languages)}")
        yield name, row


def colours(file):
    root = re.search(r":root\s*\{(.*?)\}", file.read_text(encoding="utf-8"), re.S)
    return {"k" + "".join(p.capitalize() for p in m[1].split("-")): m[2].upper() for m in re.finditer(r"--([\w-]+):\s*(#[0-9a-fA-F]{6});", root[1] if root else "")}


def unknown(repo):
    for file in sorted((repo / "games").glob("*.json")):
        for s in json.loads(file.read_text(encoding="utf-8")).get("settings", []):
            if s.get("file") != "launcher" and not s.get("platforms") and (new := set(s) - READ - UNUSED):
                yield f"{file.name}: {s['key']}: {', '.join(sorted(new))}"


def c(text):
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    repo, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    names, desktop = desktop_texts(repo / "src/shared/i18n.ts")
    languages = [id for id, _ in names]
    table = list(rows(repo, languages, desktop))
    lines = ["#pragma once", "// Made by ps5/tools/shared.py from src/shared/i18n.ts, styles.css and ps5/texts.json: not to be edited", "#include <cstddef>", "", "namespace launcher {", "",
             f"inline constexpr const char* kLanguages[] = {{{', '.join(c(l) for l in languages)}}};",
             f"inline constexpr const char* kLanguageNames[] = {{{', '.join(c(n) for _, n in names)}}};",
             f"inline constexpr int kLanguageCount = {len(names)};", "", "enum class T {", *(f"    {n}," for n, _ in table), "    kCount", "};", "",
             "inline constexpr const char* kTexts[static_cast<std::size_t>(T::kCount)][kLanguageCount] = {",
             *(f"    /* {n} */ {{{', '.join(c(r[l]) for l in languages)}}}," for n, r in table), "};", "", "namespace theme {",
             *(f"inline constexpr const char* {n} = {c(v)};" for n, v in colours(repo / "src/renderer/src/styles.css").items()), "}", "", "}  // namespace launcher", ""]
    text = "\n".join(lines)
    if not out.exists() or out.read_text(encoding="utf-8") != text:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
    new = list(unknown(repo))
    for n in new:
        print(f"shared.py: the console launcher does not know this: {n}", file=sys.stderr)
    if new and "--strict" in sys.argv:
        sys.exit(1)


if __name__ == "__main__":
    main()
