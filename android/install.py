"""Runs in the launcher's private staging slot, with the APK's ARM64 tools."""
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

mode, disc, bin_dir = sys.argv[1:]
disc = Path(disc)
clang = str(Path(bin_dir)/'libclang-bin.so')
lld = str(Path(bin_dir)/'liblld-bin.so')
sys.path.insert(0, str(Path('tools').resolve()))
import setup

def status(n, text):
    print(f'@@ {n} {text}',flush=True)

if mode == 'check':
    subprocess.run([clang,'--version'],check=True)
    subprocess.run([lld,'-flavor','gnu','--version'],check=True)
    setup.check_disc(str(disc))
    if setup.identify_disc(disc)[3] != 'exact':
        sys.exit('Il disco non corrisponde a una versione supportata.')
    sys.exit(0)

if not Path('kit/recipe.json').is_file():
    sys.exit('Pacchetto ARM64 incompleto.')
# Reuse only from the active slot, and only for the same cached image.
# prepare_code checks the generator inputs and invalidates outdated steps.
if mode == 'update':
    previous = Path('..') / ('b' if Path.cwd().name == 'a' else 'a') / 'assets'
    for folder in ('generated/src', 'generated/overlay_map', 'dumps'):
        if (previous/folder).is_dir():
            shutil.copytree(previous/folder, Path('assets')/folder)
    if (previous/'setup-state.json').is_file():
        shutil.copyfile(previous/'setup-state.json','assets/setup-state.json')
status(18,'Estrazione e verifica dei file del disco…')
setup.extract_disc(disc,{'disc'})
status(35,'Generazione del codice dalla ISO… (alcuni minuti)')
setup.prepare_code(disc,set(),3)
status(50,'Compilazione ARM64…')
recipe = json.loads(Path('kit/recipe.json').read_text())
Path('build').mkdir(exist_ok=True)
# A native-only update can relink identical translated units without Clang.
# Hash compiler inputs independently from the new runtime archives. A cache
# miss, corrupt object or modified header always falls back to compilation.
def digest(file):
    with open(file,'rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

resource = Path(os.environ['PYTHONHOME'])/'lib/clang/21'
shared = hashlib.sha256(json.dumps(recipe['flags']).encode())
for f in [Path(__file__),Path(clang)]:
    shared.update(digest(f).encode())
for lib in ('libclang-cpp.so','libLLVM.so'):
    dependency=resource.parent.parent/lib
    if dependency.is_file():
        shared.update(digest(dependency).encode())
for base in [Path('kit'),setup.CODE_ROOT,resource]:
    for f in sorted(base.rglob('*')):
        if not f.is_file() or f.suffix in ('.a','.o') or f==Path('kit/recipe.json'):
            continue
        if base==setup.CODE_ROOT and f.suffix=='.cpp':
            continue
        shared.update(str(f.relative_to(base)).encode()+b'\0'+digest(f).encode())
objects = []
def compile_one(item):
    source, obj = item
    fingerprint=shared.copy()
    fingerprint.update(str(Path(source).relative_to(setup.CODE_ROOT)).encode()+b'\0'+digest(source).encode())
    key=fingerprint.hexdigest()
    stamp=Path(obj+'.sha256')
    if mode=='update':
        cached=previous.parent/obj
        try:
            if (previous.parent/stamp).read_text()==key+' '+digest(cached):
                shutil.copyfile(cached,obj)
                shutil.copyfile(previous.parent/stamp,stamp)
                return True
        except (OSError,UnicodeError):
            pass
    args = [clang,'--driver-mode=g++','-resource-dir',os.environ['PYTHONHOME']+'/lib/clang/21',
            *recipe['flags'],'-c',source,'-o',obj]
    result = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if result.returncode:
        print(result.stdout)
        error = next((line for line in result.stdout.splitlines() if 'error:' in line), 'Clang: '+str(result.returncode))
        raise RuntimeError(error)
    stamp.write_text(key+' '+digest(obj))
    return False
for i,source in enumerate(setup.generated_files()):
    if source.endswith('.cpp'):
        objects.append((str(setup.CODE_ROOT/source),f'build/gen{i}.o'))
if not objects:
    sys.exit('Nessuna unità da compilare')
with concurrent.futures.ThreadPoolExecutor(3) as pool:
    reused=0
    for i,hit in enumerate(pool.map(compile_one,objects),1):
        reused+=int(hit)
        status(50+25*i//len(objects), f'Compilazione ARM64 · {i}/{len(objects)} · cache {reused}')
status(76,'Collegamento del motore…')
Path('game.so').unlink(missing_ok=True)
subprocess.run([lld,'-flavor','gnu',*recipe['link'],*(obj for _,obj in objects)],check=True)
Path('game.so').chmod(0o500)
for i,step in enumerate(['--compare-disc','moby','world','flight']):
    status(78+i*5,['Controllo dei dati…','Modelli e texture…','Livelli…','Sequenze di volo…'][i])
    subprocess.run([sys.executable,'-Bu','export.py',str(disc),step],check=True)
