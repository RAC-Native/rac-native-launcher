"""Pack SDL Android ports, excluding every object translated from the reference disc."""
import argparse
import json
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import zipfile


def tracked(repo, *names):
    files = subprocess.check_output(['git','ls-files','-z','--',*names], cwd=repo)
    for name in files.decode().split('\0'):
        if name:
            path = repo/name
            if path.is_symlink() or path.suffix.lower() in {'.iso','.elf','.so','.bin','.a','.o'}:
                raise ValueError(f'Unexpected file {path}')
            yield path


def check_codegen(archive, reference, prefix):
    # The game's generator hashes its own inputs, including the shared
    # translators. Check the actual archive against the CMake reference.
    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(archive) as z:
            for name in z.namelist():
                if name.startswith(('tools/','engine/tools/','src/')):
                    z.extract(name,tmp)
        cmd = [sys.executable,'-EBs','tools/codegen/generate_all.py','--code-inputs']
        result = subprocess.check_output(cmd,cwd=tmp,text=True)
    fingerprint = result.splitlines()[0]
    if f'set({prefix}_CODEGEN_FINGERPRINT "{fingerprint}")' not in reference.read_text().splitlines():
        raise ValueError(f'{prefix}: archived generator inputs differ from the reference build')


def make(args, kit):
    game, engine, build = args.game.resolve(), args.engine.resolve(), args.build.resolve()
    dl = args.chapter == 4
    target = 'deadlocked-native' if dl else f'rac{args.chapter}-native'
    gen = game/('assets/generated/src' if args.chapter!=2 else 'build/gen')
    commands = json.loads((build/'compile_commands.json').read_text())
    compiled = {}
    for c in commands:
        cmd = shlex.split(c['command'])
        if '-o' in cmd:
            compiled[cmd[cmd.index('-o')+1]] = (Path(c['file']),cmd)
    lines = subprocess.check_output(['ninja','-t','commands',target],cwd=build,text=True).splitlines()
    # compile_commands also covers the stand-alone exporters and tests. Only
    # the translation units reachable from the game belong to this recipe.
    reachable=set()
    for line in lines:
        if ' -c ' in line and ' -o ' in line:
            tokens=shlex.split(line)
            reachable.add(tokens[tokens.index('-o')+1])
    # RAC3 also translates VU programs inside the CMake build directory.
    # Replay the exact per-level commands (including the roots and index)
    # on the device. Never package these objects with the host runtime.
    def disc_source(src):
        if src.is_relative_to(gen):
            return str(src.relative_to(game))
        if src.is_relative_to(build) and src.relative_to(build).parts[0].startswith('generated_vu'):
            return 'build/'+str(src.relative_to(build))
        return None

    generated = {obj for obj,(src,_) in compiled.items() if obj in reachable and disc_source(src)}
    vu=[]
    scripts={game/'tools'/f'vu{n}local'/f'gen_vu{n}{name}.py' for n,name in [(0,'d'),(0,'l'),(1,'l')]}
    for line in lines:
        if 'local/gen_vu' not in line:
            continue
        tokens=shlex.split(line)
        start=next(i for i,t in enumerate(tokens) if Path(t) in scripts)
        parameters=[t.replace(str(game)+'/', '').replace(str(build)+'/', 'build/') for t in tokens[start:]]
        if any(Path(t).is_absolute() or '..' in Path(t).parts or t=='&&' for t in parameters):
            raise ValueError(f'Unsupported VU command {parameters}')
        vu.append(parameters)
    if args.chapter == 3 and not vu:
        raise ValueError('Missing RAC3 VU commands')
    if not generated:
        raise ValueError('Configure with the generated code in the game checkout')
    ndk = Path(compiled[next(iter(generated))][1][0]).parent.parent
    ar, strip = (ndk/'bin'/tool for tool in ('llvm-ar','llvm-strip'))
    lib = ndk/'sysroot/usr/lib/aarch64-linux-android'
    rt = ndk/'lib/clang/18/lib/linux'
    syslibs = [lib/('33' if name=='libvulkan.so' else '29')/name for name in 'crtbegin_so.o crtend_so.o libc.so libm.so libandroid.so liblog.so libdl.so libvulkan.so'.split()]
    syslibs += [lib/'libc++_static.a', lib/'libc++abi.a', rt/'libclang_rt.builtins-aarch64-android.a', rt/'aarch64/libunwind.a']
    for src in syslibs:
        shutil.copyfile(src,kit/src.name)
    sdl = args.sdl.resolve()
    paths = {ndk/'sysroot':'kit/sysroot', build:'kit/build', engine:'kit/engine', game:'kit/game', sdl:'kit/sdl'}
    def relocate(s):
        for base,dest in paths.items():
            s=s.replace(str(base),dest)
        if s.startswith(('/','-I/')) or str(ndk) in s:
            raise ValueError(f'Unmapped toolchain path {s}')
        return s

    # Ninja's actual header dependencies keep the NDK and engine subsets small.
    deps = subprocess.check_output(['ninja','-t','deps',*sorted(generated)],cwd=build,text=True)
    if 'deps not found' in deps or deps.count('#deps') != len(generated):
        raise ValueError('Build all generated objects with Ninja first')
    for name in sorted(set(line.strip() for line in deps.splitlines() if line.startswith('    '))):
        path=(build/name).resolve()
        if disc_source(path) or path.is_relative_to(ndk/'lib/clang'):
            continue
        if path.is_relative_to(game/'assets') or path.suffix.lower() in {'.cpp','.iso','.elf','.a','.o','.so'}:
            raise ValueError(f'Unexpected generated dependency {path}')
        dest=kit.parent/relocate(str(path))
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(path,dest)
    units={}
    flags=[]
    for obj in sorted(generated):
        src,cmd=compiled[obj]
        mobile=[relocate(a) for a in cmd[1:cmd.index('-o')] if a not in ('-g','-O3','-O2')]
        mobile.extend(['-O1','-g0','-fno-color-diagnostics'])
        if mobile not in flags:
            flags.append(mobile)
        rel=disc_source(src)
        if rel in units:
            raise ValueError(f'Duplicate generated source {rel}')
        units[rel]=flags.index(mobile)
    archives={}
    for line in lines:
        if 'llvm-ar ' in line:
            tokens=shlex.split(line)
            start=next(i for i,t in enumerate(tokens) if t.endswith('/llvm-ar'))
            archives[tokens[start+2]]=[t for t in tokens[start+3:] if t.endswith('.o')]
    link=('-shared -EL --fix-cortex-a53-843419 -z now -z relro -z max-page-size=16384 --hash-style=gnu '
          '--eh-frame-hdr -m aarch64linux --build-id=sha1 --no-rosegment --no-undefined --gc-sections -s '
          '-u SDL_main -soname lib'+target+'.so -o game.so kit/crtbegin_so.o -Lkit').split()
    omit=set()
    copied={}
    def allowed(obj):
        if obj in generated:
            omit.add(obj)
            return False
        if obj not in compiled or compiled[obj][0].is_relative_to(game/'assets') or disc_source(compiled[obj][0]):
            raise ValueError(f'Unverified object {obj}')
        return True
    args_link=shlex.split(lines[-1])
    for name in args_link[args_link.index('-o')+2:]:
        if not name.endswith(('.a','.o','.so')):
            continue
        out=kit/Path(name).name
        if name in copied:
            link.append(copied[name])
            continue
        if name.endswith('.so'):
            if out.name not in ('libSDL3.so','libvulkan.so'):
                raise ValueError(name)
            if out.name=='libSDL3.so':
                shutil.copyfile(sdl/'lib/libSDL3.so',out)
        elif name.endswith('.a'):
            objects=[x for x in archives[name] if allowed(x)]
            if not objects:
                continue
            if out.exists():
                raise ValueError(name)
            subprocess.run([ar,'rcs',out,*objects],cwd=build,check=True)
        elif allowed(name):
            if out.exists():
                raise ValueError(name)
            shutil.copyfile(build/name,out)
        else:
            continue
        subprocess.run([strip,'--strip-debug',out],check=True)
        copied[name]='kit/'+out.name
        link.append(copied[name])
    if omit!=generated:
        raise ValueError('The linked disc objects do not match the generator manifest')
    link.extend('-landroid -llog -ldl -lm -lc++_static -lc++abi -lclang_rt.builtins-aarch64-android -lunwind -lc kit/crtend_so.o'.split())
    (kit/'recipe.json').write_text(json.dumps(dict(chapter=args.chapter,flags=flags,units=units,link=link,vu=vu)))
    # Prove the link on the build host too. The output and the reference objects
    # are outside kit/ and never become archive entries.
    subprocess.run([ndk/'bin/ld.lld',*link,*(build/x for x in sorted(generated))],check=True,cwd=kit.parent)
    print(f'{target}: excluded {len(omit)} disc objects, verified link')
    jni=Path('app/build/bundle/jniLibs/arm64-v8a')
    jni.mkdir(parents=True,exist_ok=True)
    if args.chapter!=2:
        prefix='DL' if dl else 'RAC3'
        if not args.setup or f'{prefix}_NO_GENERATED:BOOL=ON' not in (args.setup/'CMakeCache.txt').read_text():
            raise ValueError(f'Build setup tools in a separate {prefix}_NO_GENERATED tree')
        tools={t:args.setup/t for t in (['dl-unpack','dl-levelcore'] if dl else ['rac3-unpack','rac3-levelcore'])}
    else:
        tools={'rac2-extract':build/'rac2-extract'}
    for name,src in tools.items():
        dest=jni/f'lib{name}.so'
        shutil.copyfile(src,dest)
        subprocess.run([strip,'--strip-all',dest],check=True)
    archive=Path(f'app/build/bundle/assets/port{args.chapter}.zip')
    archive.parent.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(archive.with_suffix('.tmp'),'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
        z.write('sdl_install.py','install.py')
        # 9 -> 10 only changed DL compilation. 14 adds this cache migration.
        # Pin both ends. Editing sdl_install.py disables migration by default.
        if args.chapter in (2,3):
            z.writestr('kit/compatible.json',json.dumps({
                '85b34d8480774f8147602c006384fd60a7176fcd467eac0a129a27583d575c5e': [
                    '0754411b72fdc2150dc2f517bb31863a435aff1287043054967ad9629b49b5b3',
                    'ade713dece0a829585aa9c18b4c1758f43de4ae00e4d3ec585048e416f99b90d'
                ]}))
        folders=['tools/codegen','tools/setup.json','src/game/*.h','src/game/*.hpp'] if args.chapter!=2 else ['tools/setup.py','tools/recomp','tools/disc','tools/codegen']
        if args.chapter==3:
            folders.extend(str(f.relative_to(game)) for f in scripts)
        for f in tracked(game,*folders):
            z.write(f,f.relative_to(game))
        for f in tracked(engine,'tools/codegen','tools/rac_setup'):
            z.write(f,Path('engine')/f.relative_to(engine))
        for f in kit.rglob('*'):
            if f.is_file():
                z.write(f,f.relative_to(kit.parent))
    if args.chapter != 2:
        check_codegen(archive.with_suffix('.tmp'),gen/'generated_sources.cmake',prefix)
    archive.with_suffix('.tmp').replace(archive)


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('chapter',type=int,choices=[2,3,4])
    for name in ('game','engine','build','sdl'):
        p.add_argument(name,type=Path)
    p.add_argument('--setup',type=Path)
    with tempfile.TemporaryDirectory() as tmp:
        kit=Path(tmp)/'kit'
        kit.mkdir()
        make(p.parse_args(),kit.resolve())
