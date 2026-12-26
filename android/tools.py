"""Build the Android tool bundle from pinned aarch64 packages. No Termux app required."""
import hashlib
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

cache = Path(sys.argv[1]).resolve()
cache.mkdir(parents=True, exist_ok=True)
usr = cache / 'root/data/data/com.termux/files/usr'
out = Path('app/build/bundle')
jni = out / 'jniLibs/arm64-v8a'
jni.mkdir(parents=True, exist_ok=True)
(out / 'assets').mkdir(exist_ok=True)
for line in Path('packages.lock').read_text().splitlines():
    digest, url = line.split()
    deb = cache / Path(url).name
    if not deb.exists():
        subprocess.run(['curl','-fLsS','--retry','3','-o',deb,url],check=True)
    if hashlib.sha256(deb.read_bytes()).hexdigest() != digest:
        sys.exit(f'Checksum failed: {deb.name}')
    subprocess.run(['dpkg-deb','-x',deb,cache/'root'],check=True)

for tool in ('python3.14','clang','lld'):
    shutil.copyfile(usr/'bin'/tool, jni/f'lib{tool}-bin.so')
libs = ('libandroid-support.so libandroid-posix-semaphore.so libbz2.so.1.0 liblzma.so.5 '
        'libcrypto.so.4 libssl.so.4 libexpat.so.1 libffi.so libz.so.1 libzstd.so.1 '
        'libpython3.14.so libxml2.so.16 libiconv.so libLLVM.so libclang-cpp.so libc++_shared.so')
with zipfile.ZipFile(out/'assets/tools.zip','w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
    for name in libs.split():
        z.write(usr/'lib'/name,'lib/'+name)
    for folder in ('lib/python3.14','lib/clang/21/include','share/doc'):
        for file in sorted((usr/folder).rglob('*')):
            if file.is_file() and not {'__pycache__','test','site-packages','idlelib','tkinter'} & set(file.parts):
                z.write(file,file.relative_to(usr))
