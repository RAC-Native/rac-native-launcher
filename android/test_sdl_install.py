"""Exercise the Android SDL slot installer with a small synthetic game."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class SdlInstallTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.slot = self.root/'b'
        for name in ['a','b/tools','b/kit','bin']:
            (self.root/name).mkdir(parents=True)
        (self.root/'a/game.so').write_bytes(b'current')
        (self.root/'disc.iso').write_bytes(b'example')
        (self.slot/'kit/recipe.json').write_text(json.dumps({
            'chapter':2, 'flags':[[]], 'units':{'build/gen/unit.cpp':0}, 'link':[],
        }))
        (self.slot/'tools/setup.py').write_text("""
from pathlib import Path
MRP_ASSETS = Path('assets/generated/mrp')
MRP_ASSETS_VERSION = '1'
def check_disc(image):
    if Path(image).read_bytes() != b'example':
        raise ValueError('bad disc')
def prepare_code(image,force,jobs):
    assert jobs==1
    Path('build/gen').mkdir(parents=True)
    Path('build/gen/unit.cpp').touch()
""")
        for name,script in {
                'clang-bin':'if [ "$1" != "--version" ]; then touch "$7"; fi',
                'lld-bin':'if [ "$3" != "--version" ]; then echo success >game.so; fi',
                'rac2-extract':'test "$2" = export',
        }.items():
            exe = self.root/'bin'/f'lib{name}.so'
            exe.write_text('#!/bin/sh\n'+script+'\n')
            exe.chmod(0o700)

    def invoke(self,mode='build',chapter=2):
        result=subprocess.run([sys.executable,'-B',str(Path(__file__).with_name('sdl_install.py').resolve()),
                               mode,'../disc.iso',str(self.root/'bin')],cwd=self.slot,
                              env={**os.environ,'PYTHONHOME':sys.prefix,'RAC_CHAPTER':str(chapter)},
                              capture_output=True,text=True)
        self.assertEqual((self.root/'a/game.so').read_bytes(),b'current')
        return result

    def test_verify_then_install(self):
        result=self.invoke('check')
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertFalse((self.slot/'game.so').exists())
        result=self.invoke()
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual((self.slot/'game.so').stat().st_mode & 0o777,0o500)
        self.assertEqual((self.slot/'assets/generated/mrp/version.txt').read_text(),'1\n')

    def test_wrong_chapter(self):
        self.assertNotEqual(self.invoke(chapter=3).returncode,0)
        self.assertFalse((self.slot/'game.so').exists())

    def test_wrong_disc(self):
        (self.root/'disc.iso').write_bytes(b'wrong')
        self.assertNotEqual(self.invoke('check').returncode,0)

    def test_failed_compiler(self):
        (self.root/'bin/libclang-bin.so').write_text('#!/bin/sh\nexit 1\n')
        self.assertNotEqual(self.invoke('update').returncode,0)
        self.assertFalse((self.slot/'game.so').exists())

    def test_disc_links_follow_final_name(self):
        # The launcher checks incoming.iso before renaming it to a stable
        # slot name. Only the inactive directory should change.
        for chapter, boot in ((3,'SCUS_973.53'), (4,'SCUS_974.65')):
            with self.subTest(chapter=chapter):
                kit = self.slot/'kit/recipe.json'
                kit.write_text(json.dumps({'chapter':chapter}))
                tools = self.slot/'tools'
                package = tools/'rac_setup'
                package.mkdir(exist_ok=True)
                (package/'disc.py').write_text(f"""
def boot_elf(image):
    return '{boot}', {{'{boot}':(0,4), 'I5BOOTN.ELF':(4,4)}}
def read_file(image,offset,size):
    return b'\\x7fELF' if not offset else b'boot'
""")
                link_name = f'game{chapter}.iso'
                (tools/'setup.json').write_text(json.dumps({'discs':{boot:{'link':link_name}}}))
                link = self.slot/'assets/iso'/link_name
                link.parent.mkdir(parents=True,exist_ok=True)
                link.symlink_to(self.root/'incoming.iso')
                kit.write_text(json.dumps({'chapter':7-chapter}))
                wrong = self.invoke('check',7-chapter)
                kit.write_text(json.dumps({'chapter':chapter}))
                self.assertNotEqual(wrong.returncode,0)
                self.assertEqual(link.readlink(),self.root/'incoming.iso')
                result = self.invoke('check',chapter)
                self.assertEqual(result.returncode,0,result.stderr)
                self.assertEqual(link.resolve(strict=True),self.root/'disc.iso')
                self.assertEqual((self.slot/'assets/dumps'/boot).read_bytes(),b'\x7fELF')
                if chapter == 3:
                    self.assertEqual((self.slot/'assets/dumps/I5BOOTN.ELF').read_bytes(),b'boot')

    def test_generator_progress_and_failure(self):
        import contextlib
        import io
        import sdl_install
        command = [sys.executable,'-c',"""
import sys
if '--list' in sys.argv:
    print('mkall:level1 main.cpp')
    print('fold:levels folded.cpp')
else:
    print('mkall:level1 ok 5 s')
    print('mkall:level1 ok 5 s')
    print('another message')
    if '--fail' in sys.argv:
        print('fold:levels FAIL 8 s')
        sys.exit(2)
    print('fold:levels ok 8 s')
"""]
        with contextlib.redirect_stdout(io.StringIO()) as out:
            sdl_install.generate_units(command,[])
        self.assertEqual([line.split()[1] for line in out.getvalue().splitlines()
                          if line.startswith('@@ ')],['32','37'])
        with contextlib.redirect_stdout(io.StringIO()) as out:
            with self.assertRaises(subprocess.CalledProcessError):
                sdl_install.generate_units(command,['--fail'])
        self.assertNotIn('2/2',out.getvalue())

    def test_large_mobile_translation_units(self):
        # Record Clang's actual arguments, including order. -O0 by itself
        # still runs the pass that exhausted memory in Deadlocked's boot.
        import sdl_install
        from contextlib import chdir, redirect_stdout
        import io
        (self.root/'bin/libclang-bin.so').write_text('#!/bin/sh\nfor arg in "$@"; do last=$arg; done\necho "$@" > "$last.args"\n')
        recipe = {'chapter':4, 'flags':[['-O1']], 'units':{'boot.cpp':0,'small.cpp':0}, 'link':[]}
        with chdir(self.slot), redirect_stdout(io.StringIO()):
            with Path('boot.cpp').open('wb') as f:
                f.truncate(23_000_000)
            Path('small.cpp').touch()
            from unittest.mock import patch
            with patch.dict(os.environ, PYTHONHOME=sys.prefix):
                sdl_install.compile_game(recipe,self.root/'bin')
            args = [p.read_text() for p in Path('.').rglob('*.args')]
            self.assertEqual(len(args),2)
            self.assertIn('-O1 -O0 -Xclang -disable-llvm-passes -c boot.cpp',
                          next(a for a in args if 'boot.cpp' in a))
            self.assertIn('-O1 -c small.cpp', next(a for a in args if 'small.cpp' in a))
