"""Exercise the Android installer in a temporary directory, without a disc or NDK."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class InstallerTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.target = self.root/'a'
        self.active = self.root/'b'
        for folder in ('a/tools', 'a/kit', 'b/assets/generated/src'):
            (self.root/folder).mkdir(parents=True)
        (self.active/'game.so').write_bytes(b'old')
        (self.active/'assets/setup-state.json').write_text('{}')
        (self.active/'assets/generated/src/example.cpp').write_text('previous')
        (self.target/'kit/recipe.json').write_text('{"flags": [], "link": []}')
        (self.target/'tools/setup.py').write_text("""
from pathlib import Path
CODE_ROOT = Path('assets/generated/src')
def check_disc(disc): pass
def identify_disc(disc): return (0,0,0,disc.name)
def extract_disc(disc, forced): assert 'disc' in forced
def prepare_code(disc, forced, jobs):
    # The update fast path skips generation, including creating build/.
    if not CODE_ROOT.exists():
        CODE_ROOT.mkdir(parents=True)
        (CODE_ROOT/'example.cpp').write_text('fresh')
def generated_files(): return ['example.cpp','ignored.h']
""")
        (self.target/'export.py').write_text("""
import sys
with open('steps','a') as log:
    print(sys.argv[2], file=log)
""")
        for exe, cmd in [('clang','cp "$2" "$4"'),('lld','cp build/gen0.o game.so')]:
            path = self.root/f'lib{exe}-bin.so'
            path.write_text('#!/bin/sh\n[ "$1" = --version ] && exit 0\n'+
                            ('[ "$3" = --version ] && exit 0\n' if exe=='lld' else 'shift 3\n')+cmd+'\n')
            path.chmod(0o700)

    def invoke(self, mode, disc='exact'):
        result = subprocess.run([sys.executable, '-B', Path(__file__).with_name('install.py'),
                                 mode, disc, self.root], cwd=self.target,
                                env=dict(os.environ, PYTHONHOME=sys.prefix), capture_output=True, text=True)
        self.assertEqual((self.active/'game.so').read_bytes(), b'old')
        return result

    def test_invalid_image(self):
        self.assertNotEqual(self.invoke('check','unknown').returncode, 0)
        self.assertEqual(self.invoke('check').returncode, 0)
        self.assertFalse((self.target/'game.so').exists())

    def test_same_disc_update(self):
        result = self.invoke('update')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.target/'game.so').read_text(), 'previous')
        self.assertEqual((self.target/'steps').read_text().splitlines(), ['--compare-disc','moby','world','flight'])

    def test_replacement_does_not_inherit_cache(self):
        result = self.invoke('build')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.target/'game.so').read_text(), 'fresh')

    def test_compiler_failure_stops_before_link(self):
        (self.root/'libclang-bin.so').write_text('#!/bin/sh\nexit 1\n')
        self.assertNotEqual(self.invoke('update').returncode,0)
        self.assertFalse((self.target/'game.so').exists())
        self.assertFalse((self.target/'steps').exists())

    def test_detects_corrupt_native_object(self):
        import shutil
        first=self.invoke('update')
        self.assertEqual(first.returncode,0,first.stderr)
        shutil.copytree(self.target/'build',self.active/'build')
        for corrupt in (False,True):
            if corrupt:
                (self.active/'build/gen0.o').write_bytes(b'damaged')
            for name in ('assets','build'):
                shutil.rmtree(self.target/name)
            result=self.invoke('update')
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertIn('cache '+('0' if corrupt else '1'),result.stdout)
            self.assertEqual((self.target/'game.so').read_text(),'previous')

    def test_header_change_forces_compilation(self):
        import shutil
        self.assertEqual(self.invoke('update').returncode,0)
        shutil.copytree(self.target/'build',self.active/'build')
        shutil.rmtree(self.target/'assets')
        (self.target/'kit/version.h').write_text('#define REVISION 2')
        result=self.invoke('update')
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('cache 0',result.stdout)
