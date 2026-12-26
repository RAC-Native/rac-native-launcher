"""Install a single SDL port into the inactive private slot."""
import concurrent.futures
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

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


def generate(chapter, image, binaries):
    status(18,'Lettura del programma dal disco…')
    if chapter == 2:
        import setup
        # The Android Python runtime cannot create POSIX named semaphores.
        # The serial path emits the same units without multiprocessing.Pool.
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


def compile_game(recipe,binaries):
    Path('build').mkdir(exist_ok=True)
    if recipe.get('vu'):
        status(38,'Traduzione delle unità vettoriali…')
        Path('build/generated_vu0l').mkdir(exist_ok=True)
        for args in recipe['vu']:
            run(sys.executable,'-Bu',*args)
    objects=[]
    inputs=[]
    for source,index in recipe['units'].items():
        if not Path(source).is_file():
            raise ValueError(f'Codice mancante dal disco: {source}')
        obj=f'build/unit{len(objects)}.o'
        objects.append(obj)
        inputs.append((source,recipe['flags'][index],obj))
    if not objects:
        raise ValueError('Nessuna unità da compilare')
    def compile_one(item):
        source,flags,obj=item
        # Clang still runs the mandatory inliner at -O0. In particular,
        # Deadlocked's boot.cpp can exhaust the Android process mapping limit
        # in that pass. Emit native code directly for these very large units.
        extra = []
        if Path(source).stat().st_size > 10_000_000:
            extra = ['-O0']
            if recipe['chapter'] in (3, 4):
                extra += ['-Xclang', '-disable-llvm-passes']
        args=[binaries/'libclang-bin.so','--driver-mode=g++','-resource-dir',
              os.environ['PYTHONHOME']+'/lib/clang/21',*flags,*extra,'-c',source,'-o',obj]
        result=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
        if result.returncode:
            print(result.stdout)
            error=next((s for s in result.stdout.splitlines() if 'error:' in s),str(result.returncode))
            raise RuntimeError(f'{source}: {error}')
    status(40,'Compilazione ARM64…')
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        futures=[pool.submit(compile_one,item) for item in inputs]
        try:
            for i,future in enumerate(concurrent.futures.as_completed(futures),1):
                future.result()
                status(40+49*i//len(inputs),f'Compilazione ARM64 · {i}/{len(inputs)}')
        finally:
            for future in futures:
                future.cancel()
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
    generate(chapter,image,binaries)
    compile_game(recipe,binaries)
    if chapter == 2:
        import setup
        status(94,'Esportazione di modelli e texture…')
        setup.MRP_ASSETS.mkdir(parents=True,exist_ok=True)
        run(binaries/'librac2-extract.so',image,'export',setup.MRP_ASSETS)
        (setup.MRP_ASSETS/'version.txt').write_text(setup.MRP_ASSETS_VERSION+'\n')
    else:
        export_models(binaries,image,chapter)
    # The current game needs only the finished library, dumps, disc and exports.
    shutil.rmtree('kit')
    shutil.rmtree('build')
    if chapter!=2:
        shutil.rmtree('assets/generated/src')
        if chapter==4:
            shutil.rmtree('assets/generated/levels',ignore_errors=True)
    status(99,'Attivazione…')


if __name__=='__main__':
    main()
