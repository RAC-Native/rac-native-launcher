"""Install a single SDL port into the inactive private slot."""
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

def status(n, text):
    print(f'@@ {n} {text}',flush=True)


def run(*args):
    subprocess.run(args,check=True)


def disc_check(chapter, image):
    if chapter == 2:
        import setup
        setup.check_disc(str(image))
        return
    from rac_setup import disc
    boot, files = disc.boot_elf(image)
    games = json.loads(Path('tools/setup.json').read_text())['discs']
    expected = 'SCUS_973.53' if chapter == 3 else 'SCUS_974.65'
    if boot not in games or boot != expected:
        sys.exit(f"È richiesta la ISO NTSC-U {expected}.")
    data = disc.read_file(image,*files[boot])
    if not data.startswith(b'\x7fELF'):
        sys.exit('Eseguibile del disco non valido.')
    Path('assets/dumps').mkdir(parents=True,exist_ok=True)
    Path('assets/dumps',boot).write_bytes(data)
    if chapter == 3 and 'I5BOOTN.ELF' in files:
        Path('assets/dumps/I5BOOTN.ELF').write_bytes(disc.read_file(image,*files['I5BOOTN.ELF']))
    link = Path('assets/iso',games[boot]['link'])
    link.parent.mkdir(parents=True,exist_ok=True)
    link.unlink(missing_ok=True)
    link.symlink_to(image)


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def translation_keys(recipe, image, binaries):
    # The signed kit lists only reviewed installer revisions with identical
    # translation semantics. Never read compatibility metadata from the cache.
    # Preserve unit order: the recipe maps source names to flags by index.
    # Host objects and link arguments can change without translating the disc.
    inputs = {k:v for k,v in recipe.items() if k != 'link'}
    key = hashlib.sha256(json.dumps(inputs, separators=(',', ':')).encode())

    keys=[key]
    def include(name, path):
        data=name.encode()+b'\0'+digest(path).encode()
        for candidate in keys:
            candidate.update(data)

    include('iso', image)
    current=digest(Path(__file__))
    versions=[current]
    policy=Path('kit/compatible.json')
    if recipe['chapter'] in (2,3) and policy.is_file():
        versions.extend(json.loads(policy.read_text()).get(current,[]))
    keys=[key.copy() for _ in versions]
    for candidate,version in zip(keys,versions):
        candidate.update(b'installer\0'+version.encode())
    include('clang', binaries/'libclang-bin.so')
    if recipe['chapter'] != 2:
        tool = 'librac3-unpack.so' if recipe['chapter'] == 3 else 'libdl-unpack.so'
        include(tool, binaries/tool)
    for root in ('tools', 'engine/tools', 'src', 'kit/build', 'kit/game',
                 'kit/engine', 'kit/sdl', 'kit/sysroot'):
        for path in sorted(Path(root).rglob('*')):
            if path.is_file():
                include(str(path), path)
    lib = Path(os.environ['PYTHONHOME'])/'lib'
    for name in ('libclang-cpp.so', 'libLLVM.so', 'libpython3.14.so', 'libc++_shared.so'):
        if (lib/name).is_file():
            include(name, lib/name)
    for path in sorted((lib/'clang/21').rglob('*')):
        if path.is_file():
            include(str(path.relative_to(lib)), path)
    return [candidate.hexdigest() for candidate in keys]


def translation_key(recipe, image, binaries):
    return translation_keys(recipe,image,binaries)[0]


def objects_for(recipe, directory=Path('compiled')):
    return [directory/f'unit{i}.o' for i in range(len(recipe['units']))]


def reuse_objects(recipe, key, compatible=()):
    # Only read the active slot. Never take paths or linker arguments from
    # the cache. A partial copy is disposable, like any other staging file.
    slot = Path.cwd().name
    if slot not in ('a', 'b') or not recipe['units']:
        return False
    previous = Path('..') / ('a' if slot == 'b' else 'b') / 'compiled'
    objects = objects_for(recipe)
    try:
        manifest = json.loads((previous/'manifest.json').read_text())
        if not isinstance(manifest, dict) or manifest.get('key') not in (key,*compatible):
            return False
        hashes = manifest.get('objects')
        if not isinstance(hashes, list) or len(hashes) != len(objects):
            return False
        Path('compiled').mkdir()
        for obj, expected in zip(objects, hashes):
            shutil.copyfile(previous/obj.name, obj)
            if not obj.stat().st_size or digest(obj) != expected:
                raise ValueError('Oggetto non valido')
    except (OSError, ValueError):
        shutil.rmtree('compiled', ignore_errors=True)
        return False
    return True


def save_manifest(recipe, key):
    hashes = [digest(obj) for obj in objects_for(recipe)]
    Path('compiled/manifest.json').write_text(json.dumps({'key':key, 'objects':hashes}))


def generate(chapter, image, binaries, reuse=False):
    status(18,'Lettura del programma dal disco…')
    if chapter == 2:
        import setup
        # The Android Python runtime cannot create POSIX named semaphores.
        # The serial path emits the same units without multiprocessing.Pool.
        if not reuse:
            setup.prepare_code(image,set(),1)
        return

    dumps = Path('assets/dumps')
    unpack = binaries/('librac3-unpack.so' if chapter == 3 else 'libdl-unpack.so')
    run(unpack,dumps)
    if chapter == 3:
        multiplayer = dumps/'I5BOOTN.ELF'
        if multiplayer.exists():
            run(unpack,dumps,multiplayer,'rac3_mp_main')
        sys.path.insert(0,str(Path('tools/codegen').resolve()))
        import level_image
        levels = [str(n) for n in range(1,128) if level_image.level_records(image,n) is not None]
        levels.append('front2')
    else:
        levels = ['all']
    for level in levels:
        run(sys.executable,'-Bu','tools/codegen/level_image.py',image,level,'--out',dumps)
    if reuse:
        return
    status(27,'Generazione dei livelli…')
    # RAC3 passes --jobs to fold_levels, whose multiprocessing pool needs sem_open.
    options = ['--jobs','1'] if chapter == 3 else ['--jobs','2','--no-cache']
    generate_units([sys.executable,'-Bu','tools/codegen/generate_all.py'], options)


def generate_units(command, options):
    # A level can take minutes on ARM. Count the generator's own tasks, which
    # differ from the levels extracted from the disc and the final link units.
    listing = subprocess.check_output([*command, '--list'], text=True)
    pending = {line.split()[0] for line in listing.splitlines() if line.strip()}
    total = len(pending)
    if not total:
        raise ValueError('Nessuna unità da generare')
    args = [*command, '--out', 'assets/generated', '--no-insn-comments', *options]
    with subprocess.Popen(args, stdout=subprocess.PIPE, text=True) as child:
        for line in child.stdout:
            print(line, end='', flush=True)
            fields = line.split()
            if len(fields) >= 2 and fields[0] in pending and fields[1] == 'ok':
                pending.remove(fields[0])
                done = total - len(pending)
                status(27 + 10 * done // total, f'Generazione dei livelli · {done}/{total}')
        if child.wait():
            raise subprocess.CalledProcessError(child.returncode, args)


def deadlocked_parts(path, budget=3_000_000):
    """Split only the two known oversized translator outputs at function boundaries."""
    text = path.read_text()
    functions = list(re.finditer(r'^static TrRet (\w+)\([^()\n]*\) \{$', text, re.M))
    first = text.find('static TrRet ')
    end = text.rfind('}  // namespace dl')
    if (len(functions)<2 or first<0 or end<functions[-1].end()
            or 'namespace dl {' not in text[:first] or text[end:].strip()!='}  // namespace dl'):
        raise ValueError(f'Formato della traduzione non riconosciuto: {path}')
    # All parts share the declarations. The generated entry point and the
    # registration table each remain in exactly one object. Keep symbols local
    # to the resulting library even though they now cross object boundaries.
    header = text[:first] + '#pragma GCC visibility push(hidden)\n'
    header += ''.join(f[0].removeprefix('static ')[:-2]+';\n' for f in functions)
    header += '#pragma GCC visibility pop\n'
    entry = re.sub(r'^static TrRet [^\n]+;[^\n]*\n', '', text[first:functions[0].start()], flags=re.M)
    begin = functions[0].start()
    for stop in [f.start() for f in functions[1:]] + [end]:
        if stop-begin < budget and stop != end:
            continue
        body = re.sub(r'^static TrRet ', 'TrRet ', text[begin:stop], flags=re.M)
        yield header + entry + body + '\n}  // namespace dl\n'
        begin = stop
        entry = ''


def compile_deadlocked(path, clang, linker, output):
    # A single large -O1 compile exhausts memory on the tablet. Compile the
    # parts serially inside the existing worker limit, then keep one cache
    # object per recipe entry, just like a regular compilation.
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        objects = []
        for i, contents in enumerate(deadlocked_parts(path)):
            part = Path(tmp)/f'part{i}.cpp'
            part.write_text(contents)
            obj = part.with_suffix('.o')
            run(*clang,'-iquote',path.parent,'-c',part,'-o',obj)
            objects.append(obj)
        run(linker,'-flavor','gnu','-r',*objects,'-o',output)


def compile_game(recipe,binaries,key=None):
    # The launcher clears the inactive slot before retry. Keep completed
    # translations beside it until link and export have both succeeded.
    slot = Path.cwd().name
    resume = key is not None and slot in ('a', 'b')
    directory = Path('..') / ('partial-' + slot) if resume else Path('compiled')
    if resume:
        marker = directory/'key'
        if not marker.is_file() or marker.read_bytes() != key.encode():
            if directory.exists():
                shutil.rmtree(directory)
            directory.mkdir()
            marker.write_bytes(key.encode())
    Path('build').mkdir(exist_ok=True)
    if recipe.get('vu'):
        status(38,'Traduzione delle unità vettoriali…')
        Path('build/generated_vu0l').mkdir(exist_ok=True)
        for args in recipe['vu']:
            run(sys.executable,'-Bu',*args)
    directory.mkdir(exist_ok=True)
    inputs=[]
    for (source,index),obj in zip(recipe['units'].items(), objects_for(recipe,directory)):
        if not Path(source).is_file():
            raise ValueError(f'Codice mancante dal disco: {source}')
        inputs.append((source,recipe['flags'][index],obj))
    if not inputs:
        raise ValueError('Nessuna unità da compilare')
    def compile_one(item):
        source,flags,obj=item
        if resume:
            stamp = obj.with_suffix('.sha256')
            source_hash = digest(Path(source))
            if stamp.is_file() and obj.is_file() and obj.stat().st_size:
                if stamp.read_bytes() == (source_hash + digest(obj)).encode():
                    return True
            stamp.unlink(missing_ok=True)
        # Skip the mandatory inliner on other oversized units. The two
        # Deadlocked units handled below keep the recipe's optimizations.
        extra = []
        if Path(source).stat().st_size > 10_000_000:
            extra = ['-O0']
            if recipe['chapter'] in (3, 4):
                extra += ['-Xclang', '-disable-llvm-passes']
        # A compiler surviving a killed launcher must never overwrite
        # another attempt's output, even after it has moved into an active slot.
        output = obj.with_suffix('.' + os.urandom(8).hex() + '.tmp') if resume else obj
        clang=[binaries/'libclang-bin.so','--driver-mode=g++','-resource-dir',
               os.environ['PYTHONHOME']+'/lib/clang/21',*flags]
        if recipe['chapter']==4 and source in ('assets/generated/src/game/boot/boot.cpp',
                                               'assets/generated/src/game/level/fold_level0.cpp'):
            compile_deadlocked(Path(source),clang,binaries/'liblld-bin.so',output)
        else:
            args=[*clang,*extra,'-c',source,'-o',output]
            result=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
            if result.returncode:
                print(result.stdout)
                error=next((s for s in result.stdout.splitlines() if 'error:' in s),str(result.returncode))
                output.unlink(missing_ok=True)
                raise RuntimeError(f'{source}: {error}')
        if resume:
            if not output.stat().st_size:
                raise RuntimeError(f'{source}: oggetto vuoto')
            output.replace(obj)
            stamp.write_bytes((source_hash + digest(obj)).encode())
        return False
    status(40,'Compilazione ARM64…')
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        futures=[pool.submit(compile_one,item) for item in inputs]
        resumed=0
        try:
            for i,future in enumerate(concurrent.futures.as_completed(futures),1):
                resumed += int(future.result())
                suffix = f' · {resumed} recuperati' if resumed else ''
                status(40+49*i//len(inputs),f'Compilazione ARM64 · {i}/{len(inputs)}{suffix}')
        finally:
            for future in futures:
                future.cancel()
    return directory


def link_game(recipe,binaries,directory):
    objects=objects_for(recipe,directory)
    status(90,'Collegamento del motore…')
    Path('game.so').unlink(missing_ok=True)
    run(binaries/'liblld-bin.so','-flavor','gnu',*recipe['link'],*objects)
    Path('game.so').chmod(0o500)


def export_models(binaries,image,chapter):
    # The VU programs only exist after local compilation. Use their own
    # exporters, without distributing translated code in the APK.
    import ctypes
    ctypes.CDLL(str(binaries/'libSDL3.so'), mode=ctypes.RTLD_GLOBAL)
    game=ctypes.CDLL(str(Path('game.so').resolve()))
    out=Path('assets/generated/mrp')
    out.mkdir(parents=True,exist_ok=True)
    status(94,'Esportazione delle texture…')
    run(binaries/('librac3-levelcore.so' if chapter==3 else 'libdl-levelcore.so'),'export',image,out)
    tasks=['rac_export_world']
    if chapter==3:
        tasks.append('rac_export_mobys')
    for i,name in enumerate(tasks):
        status(96+i,'Esportazione di mondi e modelli…')
        command=getattr(game,name)
        command.argtypes=[ctypes.c_int,ctypes.POINTER(ctypes.c_char_p)]
        command.restype=ctypes.c_int
        argv=(ctypes.c_char_p*4)(name.encode(),os.fsencode(image),os.fsencode(out),None)
        if command(3,argv)!=0:
            raise RuntimeError(f'Esportazione fallita ({name})')


def main():
    mode, image, binaries = sys.argv[1:]
    image, binaries = Path(image).resolve(strict=True), Path(binaries)
    sys.path[:0]=[str(Path(p).resolve()) for p in ('tools','engine/tools')]
    recipe=json.loads(Path('kit/recipe.json').read_text())
    chapter=recipe['chapter']
    if chapter not in (2,3,4) or chapter!=int(os.environ['RAC_CHAPTER']):
        sys.exit('Pacchetto incompatibile con il capitolo scelto.')
    disc_check(chapter,image)
    if mode=='check':
        run(binaries/'libclang-bin.so','--version')
        run(binaries/'liblld-bin.so','-flavor','gnu','--version')
        return
    if mode not in ('build','update'):
        sys.exit('Modalità sconosciuta')
    status(17,'Verifica del disco e dei file di compilazione…')
    key,*compatible = translation_keys(recipe, image, binaries)
    reuse = mode == 'update' and reuse_objects(recipe, key, compatible)
    generate(chapter, image, binaries, reuse)
    directory = Path("compiled")
    if reuse:
        status(89,'Riutilizzo del codice ARM64 verificato…')
    else:
        directory = compile_game(recipe,binaries,key)
    link_game(recipe,binaries,directory)
    if chapter == 2:
        import setup
        status(94,'Esportazione di modelli e texture…')
        setup.MRP_ASSETS.mkdir(parents=True,exist_ok=True)
        run(binaries/'librac2-extract.so',image,'export',setup.MRP_ASSETS)
        (setup.MRP_ASSETS/'version.txt').write_text(setup.MRP_ASSETS_VERSION+'\n')
    else:
        export_models(binaries,image,chapter)
    if directory != Path('compiled'):
        directory.rename('compiled')
        for pattern in ('key', '*.tmp', '*.sha256'):
            for path in Path('compiled').glob(pattern):
                path.unlink()
    save_manifest(recipe,key)
    shutil.rmtree('kit')
    if not reuse:
        shutil.rmtree('build')
    if chapter!=2 and not reuse:
        shutil.rmtree('assets/generated/src')
        if chapter==4:
            shutil.rmtree('assets/generated/levels',ignore_errors=True)
    status(99,'Attivazione…')


if __name__=='__main__':
    main()
