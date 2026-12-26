"""Pack only versioned game data and generators plus the filtered ARM64 kit."""
from pathlib import Path
import subprocess
import sys
import zipfile


def tracked(repo, folder):
    files = subprocess.check_output(['git', 'ls-files', '-z', '--', folder], cwd=repo)
    for name in files.decode().split('\0'):
        if name:
            path = repo/name
            if path.is_symlink() or path.suffix.lower() in {'.iso', '.elf', '.o', '.so', '.bin', '.a'}:
                sys.exit(f'Unexpected asset: {name}')
            yield path


game, engine = (Path(s).resolve() for s in sys.argv[1:3])
if not Path('app/build/kit/recipe.json').is_file():
    sys.exit('Build the ARM64 kit first (kit.py)')
with zipfile.ZipFile('app/build/bundle/assets/port.zip','w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
    for name in ['install.py','export.py']:
        z.write(name)
    for repo,folder,dest in [(game,'tools','tools'),(game,'data','data'),(engine,'tools','engine/tools')]:
        for path in tracked(repo,folder):
            z.write(path,Path(dest)/path.relative_to(repo/folder))
    for path in tracked(game,'src/game/ovl/variants_l*.cpp'):
        z.write(path,path.relative_to(game))
    for path in Path('app/build/kit').rglob('*'):
        if path.is_file():
            z.write(path,path.relative_to('app/build'))
