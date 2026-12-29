#!/usr/bin/env python3
"""The PS5 app brought to the newest stable releases: run by update.sh in its Linux container (README.md, "Updating").

update.py --root <the folder of the repositories> [check] [launcher] [rac1] [rac2] [rac3] [--no-tests] [--ftp <address>[:port][/folder]] [--copied]

For each of them: the newest stable release merged into its branch for the PS5, in clones of this tool's own; built when something
changed; the saves tried on the fake PS5; then what is new put in the launcher's app (dist/ps5/PPSA99402) and in to-copy/, for the
console. The player's own clones are read, never changed. What was made from the discs is used as it is: a release that asks for it
to be made again is not built, and said.
"""
import argparse, ftplib, json, os, pathlib, re, shutil, subprocess, sys

GITHUB = os.environ.get("PS5_UPDATE_FROM", "https://github.com/RAC-Native")
BRANCH = "port/ps5"
UPLOAD = "git -c safe.directory=* upload-pack"  # (the player's clones are another user's, seen from the container)
ITEMS = {
    "launcher": dict(repo="rac-native-launcher", mine="rac-native-launcher", name="Launcher"),
    "rac1": dict(repo="rac1-native-game", mine="rac1-native", name="Ratchet & Clank", iso="rac1-native/assets/iso/rac1.iso"),
    "rac2": dict(repo="rac2-native-game", mine="rac2-native", name="Going Commando", iso="rac2-native/iso/rac2.iso"),
    "rac3": dict(repo="rac3-native-game", mine="rac3-native", name="Up Your Arsenal", iso="rac3-native/assets/iso/rac3.iso"),
}
APP = "PPSA99402"
# What a game's generators are now, as its own setup tells it (a disc's code or assets made by others are not for this release)
MADE_BY = """
import os, subprocess, sys
root, id = sys.argv[1:3]
sys.path.insert(0, root + "/tools"); os.chdir(root); sys.argv = ["setup"]; sys.dont_write_bytecode = True
import setup as s
if id == "rac1":
    print("code", s.code_sources_fingerprint())
    for name, _, patterns in s.STEPS: print(name, s.sources_fingerprint(patterns))
elif id == "rac2":
    print("code", s.sources_fingerprint(s.RECOMP_SOURCES)); print("mrp", s.MRP_ASSETS_VERSION)
else:
    print("code", subprocess.run([sys.executable, "tools/codegen/generate_all.py", "--code-inputs"], capture_output=True, text=True, check=True).stdout.split("\\n")[0])
"""


class Stop(Exception):
    """This one cannot go on: why, for the player"""


def out(*args, cwd=None, ok=False):
    p = subprocess.run([str(a) for a in args], cwd=cwd, capture_output=True, text=True)
    if p.returncode and not ok:
        raise Stop(f"{' '.join(str(a) for a in args[:4])}: {(p.stderr or p.stdout).strip()[-600:]}")
    return p.stdout.strip() if p.returncode == 0 else ""


def git(where, *args, ok=False):
    return out("git", "-c", "safe.directory=*", "-c", "advice.detachedHead=false", "-c", "user.name=PS5 update", "-c", "user.email=ps5-update@localhost",
               "-C", where, *args, ok=ok)


def newest_release(repo, betas):
    """The highest version's tag (betas: the launcher's releases are betas so far)"""
    best = None
    for t in git(repo, "tag").split():
        m = re.fullmatch(r"v(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?", t)
        if m and (betas or m[4] is None):
            v = (int(m[1]), int(m[2]), int(m[3]), int(m[4]) if m[4] else 1 << 30)
            best = max(best or (v, t), (v, t))
    return best[1] if best else None


class Update:
    def __init__(self, root):
        self.root = root
        self.home = root / "ps5-update"
        self.work = self.home / "work"
        self.stage = self.home / "work/app" / APP
        self.app = root / "rac-native-launcher/dist/ps5" / APP
        self.to_copy = self.home / "to-copy" / APP
        self.vulkan = self.home / "tools/title/PS5_Vulkan"
        self.state_file = self.home / "state.json"
        self.state = json.loads(self.state_file.read_text()) if self.state_file.exists() else {}
        self.work.mkdir(parents=True, exist_ok=True)
        self.built_file = self.work / "built.json"  # (with the builds themselves: they may be thrown away)
        self.built = json.loads(self.built_file.read_text()) if self.built_file.exists() else {}

    def save(self, id, **values):
        self.state.setdefault(id, {}).update(values)
        self.state_file.write_text(json.dumps(self.state, indent=2) + "\n")

    def log(self, id, what, command, cwd=None, **env):
        """A long command, its words in logs/"""
        file = self.home / "logs" / f"{id}-{what}.txt"
        file.parent.mkdir(exist_ok=True)
        with open(file, "w") as f:
            code = subprocess.run([str(c) for c in command], cwd=cwd, stdout=f, stderr=subprocess.STDOUT, env=os.environ | {k: str(v) for k, v in env.items()}).returncode
        if code:
            said = [l for l in file.read_text(errors="replace").splitlines() if re.search(r"error|FAILED|not |^  ", l, re.I)][:6]
            raise Stop(f"{what} non riuscita (logs/{file.name}):\n    " + "\n    ".join(l[:200] for l in said))
        return file.read_text(errors="replace")

    # ---- the sources ----
    def fetch(self, id):
        """The clone up to date with GitHub; its release and what that would change: (tag, key)"""
        d = self.work / id
        if not (d / ".git").exists():
            shutil.rmtree(d, ignore_errors=True)
            print(f"  scarico {ITEMS[id]['repo']} (solo la prima volta)", flush=True)
            out("git", "clone", "-q", "--branch", BRANCH, f"{GITHUB}/{ITEMS[id]['repo']}.git", d)
        git(d, "fetch", "-q", "--tags", "--force", "origin")
        base = self.base(id)
        tag = newest_release(d, betas=id == "launcher")
        return tag, f"{base} {git(d, 'rev-parse', tag + '^{commit}') if tag else ''}"

    def base(self, id):
        """The PS5's branch: GitHub's, or the player's own clone's when that is further on (a merge not pushed yet)"""
        d, mine = self.work / id, self.root / ITEMS[id]["mine"]
        base = git(d, "rev-parse", f"origin/{BRANCH}")
        git(d, "fetch", "-q", "--no-tags", "--no-recurse-submodules", "--upload-pack", UPLOAD, mine, f"+refs/heads/{BRANCH}:refs/remotes/mine/{BRANCH}", ok=True)
        own = git(d, "rev-parse", "-q", "--verify", f"refs/remotes/mine/{BRANCH}", ok=True)
        return own if own and git_is_in(d, base, own) else base

    def merge(self, id, tag, key):
        """The release merged into the PS5's branch, in the clone (nothing pushed)"""
        d, engine, s = self.work / id, self.work / id / "engine", self.state.get(id, {})
        if s.get("key") == key and s.get("commit") == git(d, "rev-parse", "HEAD") and not git(d, "status", "--porcelain", "-uno"):
            return
        git(d, "merge", "--abort", ok=True)
        git(d, "checkout", "-q", "-f", "-B", "ps5-update", key.split()[0])
        game = id != "launcher"
        if game:
            git(d, "submodule", "init", "-q", "engine")
            if not (engine / ".git").exists():
                git(d, "submodule", "update", "-q", "--init", "--no-fetch", "engine", ok=True)  # (cloned; its commit may be the player's alone)
            git(engine, "fetch", "-q", "--no-tags", "--upload-pack", UPLOAD, self.root / ITEMS[id]["mine"] / "engine", "+refs/heads/port/*:refs/remotes/mine/port/*", ok=True)
            git(d, "submodule", "update", "-q", "--init", "--force", "engine")
            git(engine, "fetch", "-q", "--tags", "--force", "origin")
        if tag and not git_is_in(d, tag):
            if game:
                pin = git(d, "rev-parse", f"{tag}:engine")
                if not git_is_in(engine, pin):
                    git(engine, "merge", "-q", "--no-ff", "-m", f"Merge the engine of {tag} into the PS5's branch", pin, ok=True)
                    self.conflicts(engine, "il motore", tag)
            git(d, "merge", "-q", "--no-ff", "--no-commit", tag, ok=True)
            if game:
                git(d, "add", "engine")
            self.conflicts(d, "il gioco" if game else "il launcher", tag)
            git(d, "commit", "-q", "--no-verify", "-m", f"Merge {tag} into the PS5's branch", ok=True)
            if not git_is_in(d, tag):
                raise Stop(f"{tag} non si è unita al ramo PS5")
        self.save(id, key=key, commit=git(d, "rev-parse", "HEAD"), version=tag)

    def conflicts(self, d, what, tag):
        files = git(d, "diff", "--name-only", "--diff-filter=U").split()
        if files:
            git(d, "merge", "--abort", ok=True)
            raise Stop(f"{tag} cambia gli stessi punti del port PS5 ({what}: {', '.join(files[:5])}): va unita a mano")

    def disc_parts(self, id):
        """The disc's code and assets are of this release's generators, or a stop"""
        made = self.home / "generated" / f"{id}.txt"
        now = out(sys.executable, "-c", MADE_BY, self.work / id, id)
        if not made.exists():
            raise Stop(f"manca {made.relative_to(self.home)}")
        if now != made.read_text().strip():
            old = dict(l.split(None, 1) for l in made.read_text().strip().splitlines())
            what = [l.split()[0] for l in now.splitlines() if old.get(l.split()[0]) != l.split(None, 1)[1]]
            raise Stop(f"{self.state[id]['version']} vuole che le parti ricavate dal disco ({', '.join(what)}) siano rigenerate: per ora questo passo non è automatico")

    # ---- the builds ----
    def build(self, id):
        d = self.work / id
        common = dict(PS5_VULKAN=self.vulkan, APP=self.stage, JOBS=jobs())
        if id == "launcher":
            self.log(id, "compilazione", [d / "ps5/build.sh"], OUT=self.stage.parent, BUILD=self.work / "launcher-build", ART=self.home / "tools/art",
                     FONTS=self.root / "rac-native-launcher/node_modules", PS5_VULKAN=self.vulkan)
            return
        if not (self.stage / "eboot.bin").exists():
            self.stage.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(self.app / "eboot.bin", self.stage / "eboot.bin")
        generated = self.home / "generated" / id
        if id == "rac2":
            tools = d / ".toolchain/ps5/title"
            tools.parent.mkdir(parents=True, exist_ok=True)
            if not tools.is_symlink():
                tools.symlink_to("../../../../tools/title")
            self.log(id, "compilazione", [d / "tools/ps5/title.sh", generated], **common)
        else:
            if id == "rac1":  # (its tables, beside the program)
                shutil.copytree(d / "data", self.stage / "games/rac1/data", dirs_exist_ok=True)
            dumps = d / "assets/dumps"
            if (generated / "dumps").exists() and not dumps.exists():  # (the disc's own program: two tables are made from it by the build)
                dumps.parent.mkdir(parents=True, exist_ok=True)
                dumps.symlink_to(os.path.relpath(generated / "dumps", dumps.parent))
            up = id.upper()
            more = ["-DRAC3_LEVELS_FOLDED=ON", "-DRAC3_NET=OFF", "-DRAC3_DEVTOOLS=OFF"] if id == "rac3" else []
            self.log(id, "compilazione", [d / "engine/tools/ps5/title/build.sh", d, id, f"-D{up}_GENERATED_SRC={generated}", *more], **common)

    def fake_build(self, id):
        d, b = self.work / id, self.work / f"fake-{id}"
        fake = d / "engine/tools/ps5/fake"
        ffmpeg, headers = self.work / "fake-ffmpeg", os.environ.get("VULKAN_HEADERS", "/usr/include")
        if not (ffmpeg / "lib/libavcodec.a").exists():
            self.log(id, "prova-ffmpeg", [fake / "ffmpeg.sh", ffmpeg])
        up, env = id.upper(), dict(VULKAN_HEADERS=headers)
        cmake = ["cmake", "-S", d, "-B", b, "-G", "Ninja", "-DCMAKE_BUILD_TYPE=Release", f"-DCMAKE_TOOLCHAIN_FILE={fake}/toolchain.cmake"]
        generated = self.home / "generated" / id
        if id == "rac2":
            sdl, layer = self.work / "fake-sdl", d / "tools/ps5/title"
            if not (sdl / "lib/libps5sdl.a").exists():
                self.log(id, "prova-sdl", ["bash", layer / "sdl/build.sh", "fake", headers, sdl])
            env |= dict(RAC_PS5_LAYER=layer, RAC_PS5_LIBRARIES=sdl / "lib/libps5sdl.a")
            cmake += [f"-DRAC2_PS5_TITLE={self.vulkan}", "-DRAC2_MOVIES=ON", f"-DAVCODEC_INCLUDE_DIR={ffmpeg}/include", f"-DAVCODEC_LIBRARY={ffmpeg}/lib/libavcodec.a",
                      f"-DAVUTIL_LIBRARY={ffmpeg}/lib/libavutil.a", "-DRAC2_DEVTOOLS=OFF", f"-DRAC2_GEN_DIR={generated}", f"-DRAC_ENGINE_DIR={d}/engine",
                      f"-DSDL3_DIR={sdl}/lib/cmake/SDL3", f"-DVulkan_INCLUDE_DIR={headers}",
                      f"-DVulkan_LIBRARY={self.vulkan}/.deps/native/radv-release/nothing.a"]
        else:
            cmake += [f"-DRAC_PS5_FFMPEG={ffmpeg}", f"-D{up}_MOVIES=OFF", f"-D{up}_VULKAN=REQUIRED", f"-D{up}_GENERATED_SRC={generated}"]
        if id == "rac3":
            cmake += ["-DRAC3_LEVELS_FOLDED=ON", "-DRAC3_NET=OFF", "-DRAC3_DEVTOOLS=OFF"]
            if os.uname().machine in ("aarch64", "arm64"):  # (its x86 intrinsics by sse2neon: tools/arm)
                env |= dict(CXXFLAGS=f"-I{self.home}/tools/arm", CFLAGS=f"-I{self.home}/tools/arm")
                cmake += ["-DRAC_KNOB_VU_SSE2NEON=1"]
        if not (b / "build.ninja").exists():
            self.log(id, "prova-configurazione", cmake, **env)
        program = "rac2-app" if id == "rac2" else f"{id}-native"
        self.log(id, "prova-compilazione", ["cmake", "--build", b, "-j", jobs(), "--target", program], **env)
        return b / program

    def test(self, id):
        program, box = self.fake_build(id), pathlib.Path(os.environ.get("PS5_UPDATE_BOX", "/tmp")) / f"ps5-fake-{id}"
        said = self.log(id, "prova", [sys.executable, self.work / id / "engine/tools/ps5/fake/check_saves.py", id, program, self.app, self.root / ITEMS[id]["iso"], box])
        shutil.rmtree(box, ignore_errors=True)
        if f"{id}: passed" not in said:
            raise Stop("la prova dei salvataggi non è passata (logs/)")

    # ---- what is new, for the console ----
    def publish(self, id):
        new = []
        if id == "launcher":
            files = [p.relative_to(self.stage) for p in self.stage.rglob("*") if p.is_file() and p.relative_to(self.stage).parts[0] not in ("games", "data", "isos")]
        else:
            files = [p.relative_to(self.stage) for p in (self.stage / "games" / id).rglob("*") if p.is_file()]
        for f in files:
            if (self.app / f).is_file() and same(self.stage / f, self.app / f):
                continue
            for to in (self.app / f, self.to_copy / f):
                to.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(self.stage / f, to)
            new.append(str(f))
        return new

    def one(self, id, check, tests):
        tag, key = self.fetch(id)
        s = self.state.get(id, {})
        if s.get("done") == key:
            print(f"  aggiornato ({tag})")
            return []
        if check:
            print(f"  c'è da aggiornare: {s.get('version', 'mai preparato da qui')} -> {tag}")
            return []
        self.merge(id, tag, key)
        if id != "launcher":
            self.disc_parts(id)
        if self.built.get(id) != key:
            print(f"  compilo {tag}", flush=True)
            self.build(id)
            self.built[id] = key
            self.built_file.write_text(json.dumps(self.built) + "\n")
        if tests and id != "launcher":
            print("  provo avvio, salvataggio e ricarica", flush=True)
            self.test(id)
        new = self.publish(id)
        self.save(id, done=key)
        print(f"  {tag}: " + ("pronto" + ("" if tests or id == "launcher" else " (non provato)") if new else "nessun file cambiato"))
        return new

    def waiting(self):
        return sorted(p.relative_to(self.to_copy) for p in self.to_copy.rglob("*") if p.is_file() and p.name != ".DS_Store") if self.to_copy.exists() else []

    def send(self, address):
        """What waits, to the console by FTP; each file beside the old one first, which it then replaces"""
        m = re.fullmatch(r"([^:/]+)(?::(\d+))?(/.*)?", address)
        if not m:
            raise Stop(f"indirizzo FTP non valido: {address}")
        folder = (m[3] or f"/data/homebrew/{APP}").rstrip("/")
        with ftplib.FTP() as ftp:
            ftp.connect(m[1], int(m[2] or 2121), timeout=20)
            ftp.login()
            for _ in range(2):  # (ftpsrv tells a program's size as it would be unsigned, unless its SELF mode is off: a switch)
                try:
                    if "enabled" not in ftp.sendcmd("SELF"):
                        break
                except ftplib.error_perm:
                    break
            try:
                ftp.size(f"{folder}/eboot.bin")
            except ftplib.error_perm:
                try:
                    ftp.cwd(folder)
                except ftplib.error_perm:
                    raise Stop(f"{folder} non c'è sulla console: indica la cartella, per esempio {m[1]}/data/homebrew/{APP}")
            for f in self.waiting():
                to = f"{folder}/{f.as_posix()}"
                at = folder
                for part in f.parent.parts:
                    at += "/" + part
                    try:
                        ftp.mkd(at)
                    except ftplib.error_perm:
                        pass  # (there)
                size = (self.to_copy / f).stat().st_size
                print(f"  {f} ({size / 1e6:.0f} MB)", flush=True)
                with open(self.to_copy / f, "rb") as data:
                    ftp.storbinary(f"STOR {to}.new", data, blocksize=1 << 20)
                ftp.voidcmd("TYPE I")
                there = ftp.size(to + ".new")
                if there is not None and there != size:
                    raise Stop(f"{f}: arrivati {there} byte su {size}")
                try:
                    ftp.delete(to)
                except ftplib.error_perm:
                    pass
                ftp.rename(to + ".new", to)
                (self.to_copy / f).unlink()


def git_is_in(repo, commit, of="HEAD"):
    return subprocess.run(["git", "-c", "safe.directory=*", "-C", str(repo), "merge-base", "--is-ancestor", commit, of], capture_output=True).returncode == 0


def same(a, b):
    return a.stat().st_size == b.stat().st_size and a.read_bytes() == b.read_bytes()


def jobs():
    """One a core, a gigabyte each"""
    memory = os.sysconf("SC_PHYS_PAGES") * os.sysconf("SC_PAGE_SIZE")
    return int(os.environ.get("JOBS") or 0) or max(1, min(os.cpu_count() or 1, round(memory / 1.0e9)))


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--root", type=pathlib.Path, required=True)
    a.add_argument("what", nargs="*")
    a.add_argument("--no-tests", action="store_true")
    a.add_argument("--ftp")
    a.add_argument("--copied", action="store_true")
    o = a.parse_intermixed_args()
    check = "check" in o.what
    items = [i for i in o.what if i != "check"] or list(ITEMS)
    if bad := [i for i in items if i not in ITEMS]:
        sys.exit(f"non conosco: {', '.join(bad)} (check, {', '.join(ITEMS)})")
    u = Update(o.root.resolve())
    if o.copied:
        shutil.rmtree(u.to_copy, ignore_errors=True)
        return print("to-copy/ svuotata")
    failed = False
    for id in items:
        print(ITEMS[id]["name"], flush=True)
        try:
            u.one(id, check, not o.no_tests)
        except Stop as e:
            failed = True
            print(f"  FERMO: {e}")
    wait = u.waiting()
    if wait and o.ftp and not check:
        print("Invio alla console (con l'app chiusa)", flush=True)
        try:
            u.send(o.ftp)
            wait = u.waiting()
            print("Fatto: riavvia l'app sulla console.")
        except (Stop, OSError, ftplib.Error, EOFError) as e:
            failed = True
            wait = u.waiting()
            print(f"  FERMO: {e}")
    if wait:
        print(f"\nDa copiare sulla console, da ps5-update/to-copy/{APP} dentro la cartella {APP}:")
        for f in wait:
            print(f"  {f}")
        if any(f.parts[0] == "sce_sys" for f in wait):
            print("  (sce_sys: icona, nome e musica del riquadro si vedono solo reinstallando l'app)")
        print("Dopo averli copiati: ps5-update/update.sh --copied")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
