"""Export only the port's own objects, system stubs and headers. Never include disc-generated objects."""
import json
from pathlib import Path
import shlex
import shutil
import subprocess
import sys


game, engine, build = map(lambda s: Path(s).resolve(),sys.argv[1:])
kit = Path('app/build/kit').resolve()
if kit.exists():
    shutil.rmtree(kit)
kit.mkdir(parents=True)
commands=json.loads((build/'compile_commands.json').read_text())
gen=[c for c in commands if Path(c['file']).is_relative_to(game/'assets/generated/src')]
if not gen:
    sys.exit('Configure a reference build with RAC1_GENERATED_SRC in assets/generated/src')
args=shlex.split(gen[0]['command'])
ndk=Path(args[0]).parent.parent
ar, strip = (str(ndk/"bin"/name) for name in ("llvm-ar", "llvm-strip"))
lib=ndk/'sysroot/usr/lib/aarch64-linux-android'
rt=ndk/'lib/clang/18/lib/linux'
syslibs = [lib/'29'/name for name in ['crtbegin_so.o','crtend_so.o','libc.so','libm.so','libandroid.so','liblog.so','libdl.so']]
syslibs += [lib/'libc++_static.a', lib/'libc++abi.a',rt/'libclang_rt.builtins-aarch64-android.a', rt/'aarch64/libunwind.a']
for src in syslibs:
    shutil.copyfile(src,kit/src.name)

# Use the same defines, include order and floating point options as CMake.
flags=args[1:args.index('-o')]
paths={ndk/'sysroot':'kit/sysroot', build:'kit/build', engine:'kit/engine',game:'kit/game'}
def relocate(s):
    for base,dest in paths.items():
        s=s.replace(str(base),dest)
    if s.startswith(('/','-I/')) or str(ndk) in s:
        raise ValueError(f'Unmapped toolchain path {s}')
    return s
mobile=[relocate(a) for a in flags if a not in ('-g','-O3')]
mobile.extend(['-O2','-fno-color-diagnostics'])
# Only headers actually read by the disc-dependent units, never the units themselves.
deps=set()
for c in gen:
    a=shlex.split(c['command'])
    if a[1:a.index('-o')]!=flags:
        sys.exit('Unexpected per-file generator flags')
    text=subprocess.check_output([a[0],*flags,'-M','-MT','unit',c['file']],text=True,cwd=build)
    deps.update(shlex.split(text.replace('\\\n',' '))[2:])
for name in deps:
    p=Path(name).resolve()
    if p.is_relative_to(game/'assets') or p.is_relative_to(ndk/'lib/clang'):
        continue
    dest=kit.parent/relocate(str(p))
    dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(p,dest)

# Never copy librac1_game.a. Recreate it from an explicit list of port objects
# and verify that the omitted entries match every generated translation unit.
cmds=subprocess.check_output(['ninja','-C',build,'-t','commands','rac1-native'],text=True).splitlines()
line=next(x for x in cmds if ' qcs src/game/librac1_game.a ' in x or ' qc src/game/librac1_game.a ' in x)
objects=[x for x in shlex.split(line) if x.endswith('.o')]
omit={x for x in objects if '/assets/generated/' in x}
if not omit or omit!={shlex.split(c['command'])[-3] for c in gen}:
    sys.exit('Cannot establish the boundary between the port and generated objects')
subprocess.run([ar,'rcs',kit/'librac1_game.a',*(x for x in objects if x not in omit)],cwd=build,check=True)
args=shlex.split(cmds[-1])
link='-shared -EL --fix-cortex-a53-843419 -z now -z relro -z max-page-size=16384 --hash-style=gnu --eh-frame-hdr -m aarch64linux --build-id=sha1 --no-rosegment --no-undefined --gc-sections -s -u ANativeActivity_onCreate -soname librac1-native.so -o game.so kit/crtbegin_so.o -Lkit'.split()
for item in args[args.index('-o')+2:]:
    if not item.endswith(('.o','.a')):
        continue
    dest=kit/Path(item).name
    if item!='src/game/librac1_game.a' and not dest.exists():
        shutil.copyfile(build/item,dest)
    link.append('kit/'+dest.name)
for f in kit.glob('*.a'):
    subprocess.run([strip,'--strip-debug',f],check=True)
for f in kit.glob('*.cpp.o'):
    subprocess.run([strip,'--strip-debug',f],check=True)
link.extend('-landroid -llog -ldl -lm -lc++_static -lc++abi -lclang_rt.builtins-aarch64-android -lunwind -lc kit/crtend_so.o'.split())
(kit/'recipe.json').write_text(json.dumps(dict(flags=mobile,link=link),indent=2))
